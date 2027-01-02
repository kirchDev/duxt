---
title: Console sessions
description: Copy commands from a session without copying its output.
type: docs
---

```console
$ pwd
/home/reader
```

::code-group

```bash [Script]
$ echo hello
hello
```

```console [Session] line-numbers
$ echo \
  hello
hello
$ pwd
/home/reader
```

```Console [Transcript]
$ pwd
/home/reader
```

::

::preview
A command with its output.

#code

```console [Example]
$ echo hello
hello
```

::
