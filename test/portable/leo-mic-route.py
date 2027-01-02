"""Exercise the Leo helper's route logic without using the desktop or any sound device."""
import ast
import json
from pathlib import Path
import subprocess as sp
import unittest

# The executable initializes Opus and PulseAudio at module scope. Only load
# the production routing functions, so tests cannot open a physical mic.
path = Path(__file__).resolve().parents[2] / "bin" / "leo-mic"
tree = ast.parse(path.read_text())
tree.body = [fn for fn in tree.body if isinstance(fn, ast.FunctionDef) and fn.name in ("capture", "route")]
functions = compile(tree, str(path), "exec")


def stream(idx, source, binary="typeless", muted=False, corked=False):
    return dict(index=idx, source=source, properties={"application.process.binary": binary},
                mute=muted, corked=corked)


class Capture(unittest.TestCase):
    def setUp(self):
        self.now = 0
        self.reads = 0
        self.moves = []
        self.mute = False
        self.rows = lambda: []
        self.ns = dict(name="phone", capture_binary="typeless", monotonic=lambda: self.now, sleep=self.sleep,
                       pa=self.pulse, json=json, sp=sp)
        exec(functions, self.ns)
        self.route = self.ns["route"]

    def sleep(self, seconds):
        self.now += seconds

    def pulse(self, *args):
        if args == ("-f", "json", "list", "sources"):
            return json.dumps([dict(index=42, name="phone", mute=self.mute)])
        if args == ("-f", "json", "list", "source-outputs"):
            self.reads += 1
            return json.dumps(self.rows() + [stream(999, 7, "unrelated"), stream(998, 7, corked=True)])
        self.assertEqual(args[0], "move-source-output")
        self.assertEqual(args[2], "phone")
        self.moves.append(int(args[1]))

    def test_first_read_still_usb(self):
        self.rows = lambda: [stream(10, 7 if self.reads < 3 else 42)]
        self.route()
        self.assertEqual(self.moves, [10])
        self.assertEqual(self.reads, 4)

    def test_stream_is_recreated_while_moving(self):
        def rows():
            if self.reads == 1:
                return [stream(10, 7)]
            if self.reads == 2:
                return []
            return [stream(11, 7 if self.reads < 5 else 42)]
        self.rows = rows
        self.route()
        self.assertEqual(self.moves, [10, 11])

    def test_late_link_needs_retry(self):
        self.rows = lambda: [stream(10, 42 if len(self.moves) >= 3 else 7)]
        self.route()
        self.assertEqual(self.moves, [10, 10, 10])

    def test_unstable_and_muted_inputs_never_report_ready(self):
        self.rows = lambda: [stream(12, 42, muted=(self.reads % 2 == 0))]
        with self.assertRaisesRegex(RuntimeError, "timeout"):
            self.route()
        self.assertLess(self.now, .85)
        self.assertFalse(self.moves)

    def test_source_muted(self):
        self.mute = True
        with self.assertRaisesRegex(RuntimeError, "muted"):
            self.route()
        self.assertFalse(self.moves)

    def test_other_provider_and_empty_config(self):
        self.rows = lambda: [stream(10, 7), stream(11, 42, "alternate")]
        self.ns["capture_binary"] = "alternate"
        self.route()
        self.assertFalse(self.moves)
        self.ns["capture_binary"] = ""
        self.assertEqual(self.ns["capture"](), [])

    def test_no_capture(self):
        with self.assertRaisesRegex(RuntimeError, "timeout"):
            self.route()
        self.assertFalse(self.moves)


if __name__ == "__main__":
    unittest.main()
