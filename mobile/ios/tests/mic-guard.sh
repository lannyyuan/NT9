#!/bin/sh
# Run the actual CoreBluetooth fast-path guard with the radio state stubbed.
set -eu
cd "$(dirname "$0")"
{
cat <<'SWIFT'
import Foundation
func accepts(_ raw: Data, limit audioLimit: Int) -> Bool {
    let subscribed = true, pendingWrite = false
    let page: Int? = 1, device: Int? = 1, pendingAudio: Data? = nil
    var rejected = false
    func lost() { rejected = true }
SWIFT
sed -n '/func writeAudio(_ value: String) {/,/else { return lost() }/p' ../App.swift
cat <<'SWIFT'
        _ = p
    }
    writeAudio(raw.base64EncodedString())
    return !rejected
}

let frame = Data(repeating: 3, count: 51).base64EncodedString()
func check(_ fields: [String:Any], _ allowed: Bool, count: Int = 1) throws {
    var line: [String:Any] = ["v":1, "type":"mic", "conn":"0123456789ab", "i":1234,
                              "a":Array(repeating:frame,count:count)]
    line.merge(fields) { _, new in new }
    var raw = try JSONSerialization.data(withJSONObject: line)
    raw.append(10)
    let mtu = count == 1 ? 141 : 212
    precondition(raw.count <= mtu)
    precondition(accepts(raw, limit:mtu) == allowed, "Audio guard failed for \(fields)")
    precondition(!accepts(raw, limit:raw.count - 1))
}
for count in 1...2 {
    try check(["op":"data"], true, count:count)
    try check(["sid":99999], true, count:count)
}
try check([:], false)
try check(["sid":0], false)
try check(["sid":-1], false)
try check(["sid":"1"], false)
try check(["op":"stop"], false)
try check(["op":"stop", "sid":1, "conn":"x"], false)
try check(["op":"start", "sid":1, "conn":"x"], false)
try check(["sid":1, "type":"req"], false)
print("PASS iOS audio guard, tagged and legacy frames, MTU and rejected controls")
SWIFT
} | xcrun swift -
