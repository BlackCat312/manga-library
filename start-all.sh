#!/usr/bin/env bash

cd "$(dirname "$0")" || exit 1

bash start.sh &
bash start-mobile.sh &
wait
