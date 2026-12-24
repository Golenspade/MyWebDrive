#!/usr/bin/env bash
# Join every child before cleanup. A bare wait hides earlier failures.
check_pids=()
check_names=()

launch_check() {
  local name=$1
  shift
  "$@" &
  check_pids+=("$!")
  check_names+=("$name")
}

wait_checks() {
  local i status=0
  for i in "${!check_pids[@]}"; do
    if ! wait "${check_pids[$i]}"; then
      printf 'Check failed: %s\n' "${check_names[$i]}" >&2
      status=1
    fi
  done
  check_pids=()
  check_names=()
  return "$status"
}
