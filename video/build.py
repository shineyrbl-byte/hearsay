"""Assemble the Hearsay demo: live recording of a real run (free models) + title/problem/build/outro cards +
voiceover (macOS `say`) + burned-in captions + .srt -> video/hearsay-demo.mp4 (1920x1080).
Run from the repo root after `node video/capture.mjs` and generating vo*.aiff from video/lines.txt."""
import json
import os
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
VX, VY, VW, VH = 233, 14, 1454, 864
GAP = 0.6
SUP = "/System/Library/Fonts/Supplemental/"
FB, F, SERIF, SERIF_B, SERIF_I = SUP + "Arial Bold.ttf", SUP + "Arial Unicode.ttf", SUP + "Georgia.ttf", SUP + "Georgia Bold.ttf", SUP + "Georgia Italic.ttf"
font = lambda p, s: ImageFont.truetype(p, s)
dur = lambda f: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))
run = lambda args: subprocess.run(args, check=True, capture_output=True)

NAVY, NAVY2, PAPER, HL, INK2, GREEN, RED = (21, 31, 52), (34, 50, 82), "#f6efe0", "#ffd84d", "#c9d2e6", "#5fc58c", "#f08a76"

lines = [l.strip() for l in open("video/lines.txt") if l.strip()]
marks = json.load(open("video/marks.json"))
frames = json.load(open("video/raw/frames.json"))
vo = [dur(f"video/vo{i + 1:02}.aiff") for i in range(len(lines))]
scene = [d + GAP for d in vo]
os.makedirs("video/seg", exist_ok=True)
os.makedirs("video/panels", exist_ok=True)


def bg(d):
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(NAVY[i] + (NAVY2[i] - NAVY[i]) * k) for i in range(3)))


def wrap(d, text, f, maxw):
    out, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw:
            cur = t
        else:
            out.append(cur)
            cur = w
    out.append(cur)
    return out


def center(d, txt, f, y, col):
    d.text(((W - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill=col)


def caption_text(line):
    return (line.replace("ten euros", "€10").replace("seventeen euro", "€17").replace("Twenty-two", "22")
            .replace("Zero euros", "€0").replace("eleven seconds", "11 seconds").replace("two hours", "2 hours"))


def chunks(line):
    parts = [p.strip() for p in re.split(r"(?<=[.!?:])\s+", caption_text(line)) if p.strip()]
    merged = []
    for p in parts:
        if merged and len(merged[-1]) + len(p) < 100:
            merged[-1] += " " + p
        else:
            merged.append(p)
    return merged


def caption_band(d, title, text):
    d.text((40, 906), title.upper(), font=font(FB, 26), fill=HL)
    fc = font(F, 42)
    for i, l in enumerate(wrap(d, text, fc, W - 80)[:3]):
        d.text((40, 948 + i * 54), l, font=fc, fill="#ffffff")


def caption_panel(path, title, text):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    d.rounded_rectangle([VX - 6, VY - 6, VX + VW + 6, VY + VH + 6], radius=18, fill="#000000", outline="#3b4f7a", width=3)
    caption_band(d, title, text)
    c.save(path)


def logo(d, cx, cy, s):
    """The Hearsay mark: a speech bubble with a highlighted line and a check."""
    k = s / 64
    d.rounded_rectangle([cx - 32 * k, cy - 32 * k, cx + 32 * k, cy + 32 * k], radius=14 * k, fill="#0e1628")
    d.rounded_rectangle([cx - 22 * k, cy - 14 * k, cx + 22 * k, cy + 12 * k], radius=4 * k, fill=PAPER)
    d.polygon([(cx - 12 * k, cy + 12 * k), (cx - 12 * k, cy + 20 * k), (cx - 2 * k, cy + 12 * k)], fill=PAPER)
    d.rounded_rectangle([cx - 14 * k, cy - 6 * k, cx + 8 * k, cy - 1 * k], radius=2 * k, fill=HL)
    d.line([(cx + 10 * k, cy + 1 * k), (cx + 13 * k, cy + 4 * k), (cx + 19 * k, cy - 3 * k)], fill="#2f8f5b", width=max(2, int(3 * k)))


def card_title(path, size=(W, H)):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    logo(d, W / 2, 300, 170)
    center(d, "Hearsay", font(SERIF_B, 140), 420, "#ffffff")
    center(d, "your customer interviews, cross-examined", font(SERIF_I, 56), 600, PAPER)
    center(d, "An AI agent that turns discovery transcripts into evidence. You make the call.", font(F, 36), 720, INK2)
    center(d, "AI Agents for Founders Challenge · HETIC 2026", font(F, 30), 930, HL)
    if size != (W, H):
        c = c.resize(size, Image.LANCZOS)
    c.save(path)


def card_problem(path, caption):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    d.text((140, 80), "What founders hear vs. what it's worth", font=font(SERIF_B, 62), fill="#ffffff")
    rows = [("“Love it! Sounds great.”", "Compliment", "weight 0"),
            ("“I'd totally pay for that.”", "Hypothetical: a prediction, not a purchase", "weight 0"),
            ("“Don't you think chasing invoices is a waste of time?”", "The founder's own leading question", "flagged"),
            ("“Last month I chased four invoices. Three hours.”", "Past behaviour: actual evidence", "weight 3")]
    y = 210
    for q, label, w in rows:
        strong = w == "weight 3"
        d.rounded_rectangle([140, y, W - 140, y + 140], radius=18, fill="#0e1628", outline=("#2f8f5b" if strong else "#3b4f7a"), width=3)
        d.text((180, y + 24), q, font=font(SERIF_I, 40), fill=PAPER)
        d.text((180, y + 84), label, font=font(F, 30), fill=INK2)
        fw = font(FB, 34)
        d.text((W - 180 - d.textlength(w, font=fw), y + 28), w, font=fw, fill=GREEN if strong else RED)
        y += 162
    caption_band(d, "The problem", caption)
    c.save(path)


def card_build(path, caption):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    d.text((140, 70), "Built so you can check it, not trust it", font=font(SERIF_B, 62), fill="#ffffff")
    rows = [("Grounding check", "every quote must appear verbatim in an interviewee's words, or it's rejected"),
            ("Rule guard", "“I'd pay” / “love it” can never be counted as money spent or past behaviour"),
            ("Deterministic scoring", "visible weights: spent 3 · past 3 · workaround 2 · pain 1 · fluff 0"),
            ("Two human checkpoints", "blind call before results · decide with a reason to override"),
            ("Fallbacks", "gpt-oss-120b → gpt-oss-20b (Groq free tier) → fully offline rules"),
            ("This run", "5 interviews · 11 s · ~12k tokens · 22 quotes admitted · 0 invented · €0")]
    y = 190
    for a, b in rows:
        d.text((150, y), a, font=font(FB, 36), fill=HL)
        d.text((640, y + 2), b, font=font(F, 32), fill="#e8eefb")
        y += 104
    caption_band(d, "Under the hood", caption)
    c.save(path)


def card_outro(path):
    c = Image.new("RGB", (W, H)); d = ImageDraw.Draw(c); bg(d)
    logo(d, W / 2, 230, 120)
    center(d, "Hearsay", font(SERIF_B, 110), 330, "#ffffff")
    center(d, "hearsay-blue.vercel.app", font(F, 52), 500, HL)
    center(d, "github.com/shineyrbl-byte/hearsay", font(F, 38), 585, PAPER)
    center(d, "Free open-weight models · nothing stored · two human checkpoints", font(F, 32), 740, INK2)
    center(d, "You make the call.", font(SERIF_I, 44), 820, PAPER)
    c.save(path)


def still_mp4(png, seconds, out):
    run(["ffmpeg", "-y", "-loop", "1", "-t", f"{seconds:.3f}", "-i", png, "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "18", out])


def rec_mp4(a, b, seconds, out):
    """Frames from recording time a..b, sped up to fit `seconds` if longer, last frame held if shorter."""
    t0 = marks["t0"]
    keep = [f for f in frames if a <= f["t"] - t0 <= b]
    before = [f for f in frames if f["t"] - t0 < a]
    if before:
        keep = [dict(before[-1], t=t0 + a)] + keep
    lst = "video/seg/list.txt"
    with open(lst, "w") as fh:
        for i, f in enumerate(keep):
            nxt = keep[i + 1]["t"] if i + 1 < len(keep) else t0 + b
            fh.write(f"file '../raw/{os.path.basename(f['name'])}'\nduration {max(0.001, nxt - f['t']):.4f}\n")
        fh.write(f"file '../raw/{os.path.basename(keep[-1]['name'])}'\n")
    speed = max(1.0, (b - a) / seconds)
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-vf",
         f"setpts=PTS/{speed:.4f},fps=30,scale={VW}:{VH},tpad=stop_mode=clone:stop_duration={seconds:.3f},format=yuv420p",
         "-t", f"{seconds:.3f}", "-c:v", "libx264", "-crf", "18", out])
    return speed


def rec_scene(i, title, a, b):
    seconds = scene[i]
    speed = rec_mp4(a, b, seconds, f"video/seg/rec{i}.mp4")
    if speed > 1.3:
        title += f" · {speed:.1f}× speed"
    parts = chunks(lines[i]); total = sum(len(p) for p in parts)
    lst = f"video/seg/cap{i}.txt"
    with open(lst, "w") as fh:
        t = 0
        for j, p in enumerate(parts):
            span = vo[i] * len(p) / total if j < len(parts) - 1 else seconds - t
            png = f"video/panels/{i:02}_{j}.png"
            caption_panel(png, title, p)
            fh.write(f"file '../panels/{os.path.basename(png)}'\nduration {span:.3f}\n")
            t += span
        fh.write(f"file '../panels/{os.path.basename(png)}'\n")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-i", f"video/seg/rec{i}.mp4", "-filter_complex",
         f"[0:v]fps=30,format=yuv420p[bg];[bg][1:v]overlay={VX}:{VY}:shortest=1,format=yuv420p", "-t", f"{seconds:.3f}",
         "-c:v", "libx264", "-crf", "18", f"video/seg/s{i}.mp4"])


if __name__ == "__main__":
    m = marks
    card_title("video/panels/title.png"); still_mp4("video/panels/title.png", scene[0], "video/seg/s0.mp4")
    card_problem("video/panels/problem.png", "Compliments and promises feel like validation. They are not evidence.")
    still_mp4("video/panels/problem.png", scene[1], "video/seg/s1.mp4")
    rec_scene(2, "1 · Assumptions + transcripts", 0, m["blind"])
    rec_scene(3, "2 · Checkpoint 1: the blind call", m["blind"], m["board"])
    rec_scene(4, "3 · The evidence board", m["board"], m["pricing"])
    rec_scene(5, "Hypotheticals weigh zero", m["pricing"], m["challenge"])
    rec_scene(6, "You can challenge any tag", m["challenge"], m["challenge"] + 7.0)  # hold on the re-scored card header
    rec_scene(7, "Interviewer mirror + agent trace", m["mirror"], m["decide"])
    rec_scene(8, "4 · Checkpoint 2: you decide", m["decide"], m["log"])
    rec_scene(9, "5 · Decision log + next interview", m["log"], m["end"])
    card_build("video/panels/build.png", "Every claim can be checked against the transcript."); still_mp4("video/panels/build.png", scene[10], "video/seg/s10.mp4")
    card_outro("video/panels/outro.png"); still_mp4("video/panels/outro.png", scene[11] + 1.5, "video/seg/s11.mp4")
    N = 12

    with open("video/seg/all.txt", "w") as fh:
        for i in range(N):
            fh.write(f"file 's{i}.mp4'\n")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", "video/seg/all.txt", "-c", "copy", "video/seg/video.mp4"])

    starts = [sum(scene[:i]) for i in range(N)]
    END = sum(scene) + 1.5
    inputs, filt = [], []
    for i in range(N):
        inputs += ["-i", f"video/vo{i + 1:02}.aiff"]
        delay = int(round((starts[i] + 0.25) * 1000))
        filt.append(f"[{i}:a]aresample=44100,adelay={delay}|{delay}[a{i}]")
    filt.append("".join(f"[a{i}]" for i in range(N)) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{END:.3f}[aout]")
    run(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(filt), "-map", "[aout]", "-ac", "2", "video/voice.wav"])
    run(["ffmpeg", "-y", "-i", "video/seg/video.mp4", "-i", "video/voice.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "160k", "-t", f"{END:.3f}", "-movflags", "+faststart", "video/hearsay-demo.mp4"])

    def ts(x):
        ms = int(round(x * 1000)); return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
    with open("video/hearsay-demo.srt", "w") as fh:
        k = 1
        for i in range(N):
            parts = chunks(lines[i]); total = sum(len(p) for p in parts); t = starts[i] + 0.25
            for p in parts:
                span = vo[i] * len(p) / total
                fh.write(f"{k}\n{ts(t)} --> {ts(t + span)}\n{p}\n\n"); k += 1; t += span
    card_title("video/thumbnail.png", (1280, 720))
    print(f"done: {END:.1f}s")
