"""Run the built server as a child and name whoever signals it (#180).

`built-server.ts` starts the server through this witness on Linux. In a full
`pnpm check` the server sometimes shuts down gracefully under a check, which
is Nitro answering SIGTERM or SIGINT, and Node cannot say who sent either:
it never exposes the kernel's `siginfo`. Python's standard library and libc
can, at both places a sender may aim:

- at the witness, which blocks SIGTERM and SIGINT and reads them with
  `sigwaitinfo`, then forwards each to the server once;
- at the server's own pid, which the witness traces (`PTRACE_SEIZE`, allowed
  for a parent under Yama's default scope). Every signal the server receives
  stops it briefly; the witness reads the sender with `PTRACE_GETSIGINFO` and
  lets the signal through unchanged — a stopping signal still stops it, until
  SIGCONT. A kernel that refuses the trace leaves
  this half out and says so in the report (`serverTraced: false`).

The report is one `DUXT_SERVER_SIGNAL` line: the receiver, the sender's pid
and uid, how the signal was raised, and the sender's ancestry as process
names and pids. Never a command line: those belong to unrelated processes and
would end up in a failing check's log. Reporting is best-effort: an
unwritable stderr loses the line, never the signal or the server's shutdown.

The server runs in its own process group, so a signal to the check's group
reaches it once, through the witness. It dies with the witness
(PR_SET_PDEATHSIG). Its exit code or terminating signal, SIGKILL included,
becomes the witness's own.
"""

import ctypes
import errno
import json
import os
import signal
import subprocess
import sys
import time

WATCHED = {signal.SIGTERM, signal.SIGINT}
STOPPING = {signal.SIGSTOP, signal.SIGTSTP, signal.SIGTTIN, signal.SIGTTOU}
CODES = {0: "SI_USER", 0x80: "SI_KERNEL", -1: "SI_QUEUE", -6: "SI_TKILL"}

PTRACE_CONT = 7
PTRACE_GETSIGINFO = 0x4202
PTRACE_SEIZE = 0x4206
PTRACE_LISTEN = 0x4208
PTRACE_EVENT_STOP = 128
WALL = 0x40000000

libc = ctypes.CDLL(None, use_errno=True)
libc.ptrace.restype = ctypes.c_long
libc.ptrace.argtypes = [ctypes.c_long, ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p]


class SigInfo(ctypes.Structure):
    # The kill() view of siginfo_t on 64-bit Linux: the union starts at 16.
    _fields_ = [
        ("si_signo", ctypes.c_int),
        ("si_errno", ctypes.c_int),
        ("si_code", ctypes.c_int),
        ("_pad", ctypes.c_int),
        ("si_pid", ctypes.c_int),
        ("si_uid", ctypes.c_uint),
        ("_rest", ctypes.c_byte * 104),
    ]


def stat(pid):
    """(name, ppid, pgid) from /proc, or None once the process is gone."""
    try:
        with open(f"/proc/{pid}/stat", encoding="utf-8", errors="replace") as file:
            raw = file.read()
    except OSError:
        return None
    name = raw[raw.index("(") + 1 : raw.rindex(")")]
    fields = raw[raw.rindex(")") + 2 :].split()
    return name, int(fields[1]), int(fields[2])


def ancestry(pid):
    chain = []
    while pid > 0 and len(chain) < 12:
        info = stat(pid)
        if info is None:
            chain.append({"pid": pid, "name": None})
            break
        chain.append({"pid": pid, "name": info[0], "pgid": info[2]})
        pid = info[1]
    return chain


def report(receiver, signo, code, sender, uid, server, traced):
    line = {
        "receiver": receiver,
        "signal": signal.Signals(signo).name,
        "code": CODES.get(code, code),
        "at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "sender": {"pid": sender, "uid": uid},
        "senderIsCheck": sender == os.getppid(),
        "senderAncestry": ancestry(sender) if sender else [],
        "witness": {"pid": os.getpid(), "pgid": os.getpgid(0), "ppid": os.getppid()},
        "server": server,
        "serverTraced": traced,
    }
    try:
        os.write(2, f"DUXT_SERVER_SIGNAL {json.dumps(line)}\n".encode())
    except OSError:
        pass


def child_setup():
    signal.pthread_sigmask(signal.SIG_UNBLOCK, WATCHED | {signal.SIGCHLD})
    os.setpgid(0, 0)
    libc.prctl(1, signal.SIGKILL)  # PR_SET_PDEATHSIG


def die_like(status):
    """Leave the way the server left: its exit code, or its signal."""
    if os.WIFEXITED(status):
        sys.exit(os.WEXITSTATUS(status))
    signo = os.WTERMSIG(status)
    if signo not in (signal.SIGKILL, signal.SIGSTOP):
        signal.signal(signo, signal.SIG_DFL)
        signal.pthread_sigmask(signal.SIG_UNBLOCK, {signo})
    os.kill(os.getpid(), signo)
    sys.exit(128 + signo)


def main():
    signal.pthread_sigmask(signal.SIG_BLOCK, WATCHED | {signal.SIGCHLD})
    server = subprocess.Popen(sys.argv[1:], preexec_fn=child_setup)
    pid = server.pid
    traced = libc.ptrace(PTRACE_SEIZE, pid, None, None) == 0

    while True:
        info = signal.sigwaitinfo(WATCHED | {signal.SIGCHLD})
        if info.si_signo in WATCHED:
            report("witness", info.si_signo, info.si_code, info.si_pid,
                   info.si_uid, pid, traced)
            try:
                os.kill(pid, info.si_signo)
            except ProcessLookupError:
                pass

        while True:
            try:
                waited, status = os.waitpid(pid, os.WNOHANG | WALL)
            except ChildProcessError:
                return sys.exit(1)
            if waited == 0:
                break
            if os.WIFEXITED(status) or os.WIFSIGNALED(status):
                die_like(status)
            if not os.WIFSTOPPED(status):
                continue
            signo = os.WSTOPSIG(status)
            if status >> 16 == PTRACE_EVENT_STOP:
                # A group stop under PTRACE_SEIZE: the server was stopped, and
                # stays stopped until a SIGCONT wakes it. PTRACE_CONT would
                # resume it (review of #207, round 3). Any other event stop
                # (the trap after that SIGCONT) is resumed with nothing.
                request = PTRACE_LISTEN if signo in STOPPING else PTRACE_CONT
                libc.ptrace(request, pid, None, None)
                continue
            if signo in WATCHED:
                siginfo = SigInfo()
                if libc.ptrace(PTRACE_GETSIGINFO, pid, None, ctypes.byref(siginfo)) == 0:
                    # A signal the witness forwarded was reported on arrival.
                    if siginfo.si_pid != os.getpid():
                        report("server", signo, siginfo.si_code, siginfo.si_pid,
                               siginfo.si_uid, pid, traced)
            # Every signal goes through unchanged.
            if libc.ptrace(PTRACE_CONT, pid, None, ctypes.c_void_p(signo)) != 0:
                if ctypes.get_errno() != errno.ESRCH:
                    os.kill(pid, signo)


if __name__ == "__main__":
    main()
