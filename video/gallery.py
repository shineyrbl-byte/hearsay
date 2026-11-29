"""Devpost gallery (3:2, 1800x1200): real frames from the recorded live run on branded panels -> ~/Downloads/hearsay-N-*.png"""
import json, os, subprocess
from PIL import Image, ImageDraw
import importlib.util
spec = importlib.util.spec_from_file_location("b", "video/build.py"); b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)

GW, GH = 1800, 1200
OUT = os.path.expanduser("~/Downloads")
m = b.marks; fr = b.frames; t0 = m["t0"]

def frame(k, d):
    t = t0 + m[k] + d
    return Image.open(min(fr, key=lambda x: abs(x["t"] - t))["name"])

def panel(name, kicker, title, sub, img=None):
    c = Image.new("RGB", (GW, GH)); d = ImageDraw.Draw(c)
    for y in range(GH):
        k = y / GH; d.line([(0, y), (GW, y)], fill=tuple(int(b.NAVY[i] + (b.NAVY2[i] - b.NAVY[i]) * k) for i in range(3)))
    d.text((70, 52), kicker.upper(), font=b.font(b.FB, 28), fill=b.HL)
    d.text((70, 92), title, font=b.font(b.SERIF_B, 58), fill="#ffffff")
    for i, l in enumerate(b.wrap(d, sub, b.font(b.F, 30), GW - 140)[:2]):
        d.text((70, 172 + i * 40), l, font=b.font(b.F, 30), fill=b.INK2)
    if img is not None:
        box = (GW - 140, GH - 290)
        im = img.copy(); im.thumbnail(box, Image.LANCZOS)
        x, y = (GW - im.width) // 2, 265 + (box[1] - im.height) // 2
        d.rounded_rectangle([x - 8, y - 8, x + im.width + 8, y + im.height + 8], radius=16, fill="#000000", outline="#3b4f7a", width=3)
        c.paste(im, (x, y))
    c.save(f"{OUT}/hearsay-{name}.png")

def crop(im, box):  # box as fractions of the frame
    w, h = im.size
    return im.crop((int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h)))

# 1 cover + 2 problem: reuse the video cards at 3:2
b.card_title("video/panels/title.png")
cov = Image.open("video/panels/title.png").crop((0, 0, 1920, 1080)).resize((1800, 1012), Image.LANCZOS)
c = Image.new("RGB", (GW, GH), b.NAVY); c.paste(cov, (0, 94)); c.save(f"{OUT}/hearsay-1-cover.png")
b.card_problem("video/panels/problem.png", "Compliments and promises feel like validation. They are not evidence.")
pr = Image.open("video/panels/problem.png").crop((0, 0, 1920, 1080)).resize((1800, 1012), Image.LANCZOS)
c = Image.new("RGB", (GW, GH), b.NAVY); c.paste(pr, (0, 94)); c.save(f"{OUT}/hearsay-2-problem.png")

panel("3-blind-call", "Human checkpoint 1", "The blind call: your gut, before any AI",
      "You record a verdict per assumption first. The agent reads the interviews in the background, but results stay hidden until you lock your calls.",
      frame("blind", 6.2))
panel("4-evidence-board", "Grounded evidence", "Every quote verbatim. Code does the scoring.",
      "Gut vs evidence per assumption, with the maths shown. Strong evidence for, against, and discounted fluff. Open any quote in its transcript.",
      frame("board", 2))
panel("5-hypotheticals-zero", "Critical thinking by design", "“I'd pay for that” weighs zero",
      "Three people said they'd pay; all hypotheticals. The only strong support rests on one interviewee, and Hearsay says so.",
      crop(frame("pricing", 5), (0, 0, 0.66, 1)))
panel("6-challenge", "You overrule the AI", "Challenge any tag, and watch the verdict move",
      "Maya pays €17/month for a tool, but turned its reminders off. Re-tag it as neutral, and the pricing assumption drops to 'not enough evidence'.",
      crop(frame("challenge", 6.5), (0, 0, 0.66, 1)))
panel("7-mirror-trace", "Transparency", "It audits your questions, and itself",
      "Leading and pitching questions flagged with tips, talk-time vs the 30% rule, and a trace of every free model call and every rejected quote.",
      frame("mirror", 3))
panel("8-decide", "Human checkpoint 2", "You make the call, with a reason",
      "Clashes first. Accept, mark 'needs more interviews', or override, but an override needs a written reason that goes into the decision log.",
      frame("log", -1.5))
panel("9-log-questions", "Outputs", "Decision log + the next interview, self-checked",
      "Markdown log to share, measured time saved, and questions aimed at your weakest assumptions, checked against the same leading-question rules.",
      frame("log", 8.5))
subprocess.run(["qlmanage", "-t", "-s", "1800", "-o", "video/panels", "docs/architecture.svg"], capture_output=True)
arch = Image.open("video/panels/architecture.svg.png").convert("RGB")
bbox = Image.eval(arch.convert("L"), lambda v: 255 if v < 250 else 0).getbbox(); arch = arch.crop(bbox)
panel("10-architecture", "Architecture", "Free models propose. Code verifies. You decide.",
      "Vite + TypeScript in the browser, one Vercel edge function, Groq free tier (gpt-oss-120b → 20b → offline rules). Nothing stored.", arch)
print("ok")
