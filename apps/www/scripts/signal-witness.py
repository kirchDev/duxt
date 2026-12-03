"""Run the built server as a child and name whoever signals it (#180).

`built-server.ts` starts the server through this witness on Linux. In a full
`pnpm check` the server sometimes shuts down gracefully under a check, which
is Nitro answering SIGTERM or SIGINT, and Node cannot say who sent either:
it never exposes the kernel's `siginfo`. Python's standard library can.

The witness blocks SIGTERM and SIGINT, waits for them with `sigwaitinfo`,
and writes one `DUXT_SERVER_SIGNAL` line naming the sender's pid and uid,
how the signal was raised, and the sender's ancestry as process names and
pids. Never a command line: those belong to unrelated processes and would
end up in a failing check's log. Then it forwards the signal to the server,
once, and leaves its exit code or signal as the witness's own.

The server runs in its own process group, so a signal to the check's group
reaches it once, through the witness, rather than twice. It dies with the
witness (PR_SET_PDEATHSIG), so a SIGKILL to the witness cannot leave a
server bound to the port.

Reporting is best-effort: an unwritable stderr loses the line, never the
forwarding or the server's own shutdown.
"""

import ctypes
import json
import os
import signal
import subprocess
import sys
import time

WATCHED = {signal.SIGTERM, signal.SIGINT}
CODES = {0: "SI_USER", 0x80: "SI_KERNEL", -1: "SI_QUEUE", -6: "SI_TKILL"}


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


def report(info, server):
    sender = info.si_pid
    line = {
        "signal": signal.Signals(info.si_signo).name,
        "code": CODES.get(info.si_code, info.si_code),
        "at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "sender": {"pid": sender, "uid": info.si_uid},
        "senderIsCheck": sender == os.getppid(),
        "senderAncestry": ancestry(sender) if sender else [],
        "witness": {"pid": os.getpid(), "pgid": os.getpgid(0), "ppid": os.getppid()},
        "server": server,
    }
    try:
        os.write(2, f"DUXT_SERVER_SIGNAL {json.dumps(line)}\n".encode())
    except OSError:
        pass


def child_setup():
    signal.pthread_sigmask(signal.SIG_UNBLOCK, WATCHED | {signal.SIGCHLD})
    os.setpgid(0, 0)
    try:
        ctypes.CDLL(None, use_errno=True).prctl(1, signal.SIGKILL)  # PR_SET_PDEATHSIG
    except OSError:
        pass


def main():
    signal.pthread_sigmask(signal.SIG_BLOCK, WATCHED | {signal.SIGCHLD})
    server = subprocess.Popen(sys.argv[1:], preexec_fn=child_setup)

    while True:
        info = signal.sigwaitinfo(WATCHED | {signal.SIGCHLD})
        if info.si_signo in WATCHED:
            report(info, server.pid)
            try:
                os.kill(server.pid, info.si_signo)
            except ProcessLookupError:
                pass
        if server.poll() is not None:
            break

    code = server.returncode
    if code < 0:
        signal.signal(-code, signal.SIG_DFL)
        signal.pthread_sigmask(signal.SIG_UNBLOCK, {-code})
        os.kill(os.getpid(), -code)
    sys.exit(code)


if __name__ == "__main__":
    main()
