"""Generate the study's matched voice banks and matching captions."""
from pathlib import Path
import json
import sys
import wave

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / "reachy-studio"))
from interaction import MODELS, kokoro_phonemes

speakers = {"lily": "af_heart", "atlas": "am_michael"}
lines = {
    "size": "A larger ring can’t go on top of a smaller one.",
    "goal": "Stack all the rings on peg 3 to finish.",
    "top": "Only the top ring on each peg can move.",
    "hello": "Hi, I’m Reachy! I’m glad you’re here. Let’s get you started.",
    "bonus": "Ready for six rings? You’ll need at least sixty-three moves to solve this one. I’m here if you need a hint.",
    "rejoin": "Welcome back! We’ve got five rings this time. I’m here if you’d like a hint.",
    "team-one": "Nice move! We’ve got this.",
    "team-two": "We’re getting there together.",
    "team-three": "That worked! Nice teamwork.",
    "rules-goal": "Move the whole tower from peg 1 to peg 3.",
    "rules-two": "Move one top ring at a time. Never put a larger ring on a smaller one.",
    "rules-moves": "With three rings, you need at least seven moves to solve the puzzle. With five rings, you need at least thirty-one moves.",
    "collaborative-ready": "Let’s work together. You can ask me for a suggestion.",
    "directive-ready": "Follow my instructions. Ask for the next move when needed.",
    "collaborative-offer": "Would you like us to try a move together?",
    "directive-offer": "Select a hint for the next instruction.",
    "collaborative-dismiss": "We can come back to it later.",
    "directive-dismiss": "Continue on your own.",
    "warm-ready": "I’m glad to help. Ask for a hint anytime.",
    "firm-ready": "Hints are available. Ask when needed.",
    "warm-offer": "You’ve got this. Would you like a hint?",
    "firm-offer": "A hint is available. Do you want it?",
    "warm-dismiss": "Of course. I’m here if you need me.",
    "firm-dismiss": "Hint dismissed.",
}
for disk, color in enumerate(("orange", "coral", "teal", "purple", "yellow", "blue")):
    for source in range(1, 4):
        for target in range(1, 4):
            if source == target:
                continue
            key = f"{disk}-{source}-{target}"
            move = f"the {color} ring from peg {source} to peg {target}"
            lines["collaborative-"+key] = [f"How about moving {move}?", f"Let’s move {move}.", f"We could move {move}."][(disk+source+target)%3]
            lines["directive-"+key] = f"Move {move}."
            lines["warm-"+key] = ["You’ve got this.", "I’m with you.", "Happy to help."][(disk+source+target)%3] + f" Move {move}."

def record(name, text, bank):
    spoken = text
    phonemes = kokoro_phonemes(spoken, voice.tokenizer)
    samples, rate = voice.create(phonemes, voice=speakers[bank], speed=(.94 if bank == "lily" else 1.06), is_phonemes=True, trim=False)
    # Slightly widen the register contrast, preserving a common 24 kHz file rate.
    from scipy.signal import resample_poly
    samples = resample_poly(samples, 100, 104 if bank == "lily" else 94)
    # Keep breath space at both ends and normalize active speech, with peak headroom.
    active = np.flatnonzero(abs(samples) > .008)
    if not len(active):
        raise ValueError(name)
    start, end = max(0, active[0]-int(.09*rate)), active[-1]+int(.19*rate)
    samples = np.pad(samples[start:end], (0, max(0, end-len(samples))))
    samples *= min(.09/np.sqrt(np.mean(samples**2)), .92/np.max(abs(samples)))
    with wave.open(str(output / (name + ".wav")), "wb") as stream:
        stream.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        stream.writeframes((samples * 32767).astype("<i2").tobytes())

if __name__ == "__main__":
    (root / "lines.js").write_text("window.REACHY_LINES = " + json.dumps(lines, ensure_ascii=False, indent=2) + ";\n", encoding="utf8")
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(str(MODELS / "kokoro-v1.0.onnx"), sess_options=options, providers=["CPUExecutionProvider"])
    voice = Kokoro.from_session(session, str(MODELS / "voices-v1.0.bin"))
    for bank in speakers:
        output = root / "media" / "voice" / bank
        output.mkdir(exist_ok=True, parents=True)
        for name in sys.argv[1:] or lines:
            record(name, lines[name], bank)
            print(bank, name, flush=True)
