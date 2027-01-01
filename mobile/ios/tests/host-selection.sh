#!/bin/bash
# Exercise the actual host-selection code using temporary preferences, no radio or phone.
set -euo pipefail
cd "$(dirname "$0")/.."
{
  echo 'import Foundation'
  sed -n '/^private struct HostSelection {/,/^}/p' App.swift
  cat <<'SWIFT'
func verify() {
    let suite = "nt9-test-" + UUID().uuidString
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    defaults.set(3, forKey: "host")
    var s = HostSelection(defaults: defaults)
    precondition(s.selected == 3 && s.fallback == nil)
    precondition(s.select(2) && s.fallback == nil) // Legacy hint has never reached ready.
    precondition(!s.ready(3) && s.lastReady == nil)
    precondition(s.ready(2) && s.fallback == nil)
    precondition(s.select(3) && s.fallback == 2)
    precondition(!s.select(99) && s.selected == 3)
    precondition(HostSelection(defaults: defaults).selected == 3) // Keep selected even if killed before ready.
    precondition(s.select(4) && s.fallback == 2)
    precondition(!s.ready(3)) // Stale ready cannot commit.
    precondition(s.select(s.fallback!) && s.selected == 2 && s.fallback == nil)
    for source in 2...4 {
        precondition(s.select(source) && s.ready(source))
        for candidate in 2...4 where candidate != source {
            precondition(s.select(candidate) && s.fallback == source)
            precondition(!s.ready(source) && s.lastReady == source)
            precondition(s.select(s.fallback!) && s.fallback == nil)
            precondition(s.select(candidate) && s.ready(candidate) && s.fallback == nil)
            s = HostSelection(defaults: defaults)
            precondition(s.selected == candidate && s.fallback == nil)
            precondition(s.select(source) && s.ready(source))
        }
    }
    print("PASS: legacy migration, stale ready, six directed switches, explicit back, retain selected on relaunch")
}
verify()
SWIFT
} | xcrun swift -swift-version 5 -
