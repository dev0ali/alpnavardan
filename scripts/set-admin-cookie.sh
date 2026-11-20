#!/bin/bash
# Set the minted admin session cookie in agent-browser without echoing the token.
TOKEN=$(cat /tmp/cg_session.txt)
agent-browser cookies set cg_session "$TOKEN" >/dev/null
echo "cookie set"
