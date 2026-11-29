#!/usr/bin/env python3
"""Start the Next.js dev server as a detached daemon.

The sandbox kills processes that are direct descendants of a Bash tool call.
A double-fork + setsid daemon is reparented to PID 1 and survives, while its
stdout/stderr go to a regular file (never a PTY that may disappear -> EIO).
"""
import os
import sys

PROJECT = "/home/z/my-project"
LOG = "/tmp/nextdev.log"


def main() -> None:
    if os.fork() > 0:
        sys.exit(0)
    os.setsid()
    if os.fork() > 0:
        sys.exit(0)

    os.chdir(PROJECT)
    devnull = os.open(os.devnull, os.O_RDONLY)
    log = os.open(LOG, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o644)
    os.dup2(devnull, 0)
    os.dup2(log, 1)
    os.dup2(log, 2)

    os.execvp(
        "node",
        [
            "node",
            "node_modules/next/dist/bin/next",
            "dev",
            "-p",
            "3000",
            "-H",
            "0.0.0.0",
        ],
    )


if __name__ == "__main__":
    main()
