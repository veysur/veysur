---
title: Install VeySur
description: Install a self-hosted VeySur instance from a release package.
---

You need Docker (Compose 2.22 or later), 3 GB of RAM and 10 GB of free disk.

## Try it on your own machine

```bash
curl -fLO https://github.com/veysur/veysur/releases/latest/download/veysur.tar.gz
tar -xzf veysur.tar.gz && cd veysur
./install.sh --local --email you@example.com
```

Open https://localhost, accept the certificate warning and sign in with the password the installer printed.

## Install on a server

Point your domain at the server, open ports 80 and 443, then:

```bash
curl -fLO https://github.com/veysur/veysur/releases/latest/download/veysur.tar.gz
tar -xzf veysur.tar.gz && cd veysur
./install.sh --domain surveys.example.org --email you@example.com
```

The installer generates every secret, starts VeySur with automatic HTTPS, creates the first administrator and
prints its password once. Store it securely. Everything else takes its default; `./install.sh --help` lists
the options, and `--interactive` asks about every setting.

The thin release downloads its images when installing. The `veysur-with-images.tar.gz` package bundles them for
servers without registry access.

## Windows

Run `wsl --install` in PowerShell, install Docker Desktop with WSL integration turned on, then follow "Try it on
your own machine" in the Linux terminal, from your home folder. To host VeySur for other people, use a Linux
server.

## Check email

Once a mail relay is configured, send a test message:

```bash
./scripts/veysur.sh mail-test you@example.com
```

## Day-to-day commands

`./scripts/veysur.sh` also provides `status`, `logs`, `restart` and `stop`.
