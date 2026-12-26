"""Generates the SVG thumbnails and logo used by PLAYZONE. Run: python tests/make-art.py"""
import math, random, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
random.seed(7)

def rect(x, y, w, h, fill, rx=0, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" {extra}/>'
def circ(x, y, r, fill, extra=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" {extra}/>'
def poly(pts, fill, extra=""):
    return f'<polygon points="{" ".join(f"{x},{y}" for x, y in pts)}" fill="{fill}" {extra}/>'
def path(d, stroke="none", width=0, fill="none", extra=""):
    return f'<path d="{d}" stroke="{stroke}" stroke-width="{width}" fill="{fill}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'
def stars(n, maxy=300):
    return "".join(circ(random.randint(0, 480), random.randint(0, maxy), random.choice([1, 1, 2]), "#fff", 'opacity=".7"') for _ in range(n))

def save(name, top, bottom, body, title):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" preserveAspectRatio="xMidYMid slice">'
           f'<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient></defs>'
           f'{rect(0,0,480,300,"url(#bg)")}{body}'
           f'<text x="20" y="40" font-family="Segoe UI,Arial" font-weight="900" font-style="italic" font-size="27" fill="#fff" stroke="#090a16" stroke-width="6" paint-order="stroke">{title}</text></svg>')
    (ROOT / "assets/images" / f"{name}.svg").write_text(svg, encoding="utf-8")

def car(x, y, s, color):
    return (f'<g transform="translate({x},{y}) scale({s})">' + rect(-52, 8, 104, 16, "#000", 8, 'opacity=".35"')
            + rect(-46, -14, 92, 30, color, 9) + poly([(-30, -14), (-20, -38), (20, -38), (30, -14)], color)
            + poly([(-24, -16), (-16, -32), (16, -32), (24, -16)], "#0d1430")
            + rect(-40, -6, 18, 7, "#ff3b4d", 2) + rect(22, -6, 18, 7, "#ff3b4d", 2)
            + rect(-48, 10, 18, 14, "#101018", 4) + rect(30, 10, 18, 14, "#101018", 4) + "</g>")

# traffic racer
b = circ(240, 130, 55, "#ffb35c") + "".join(rect(x, 140 - h, 30, h, "#191140") for x, h in zip(range(0, 480, 36), [50,80,35,66,40,30,20,28,55,90,45,70,38,60]))
b += rect(0, 140, 480, 160, "#173524") + poly([(215,140),(265,140),(520,300),(-40,300)], "#2b2d42")
b += path("M230 140 L120 300", "#fff", 3) + path("M250 140 L360 300", "#fff", 3)
b += car(206, 195, .45, "#22b8ff") + car(300, 232, .8, "#ffc94d") + car(196, 272, 1.15, "#ff3d68")
save("traffic-racer", "#3a1c71", "#ff7b6b", b, "TRAFFIC RACER")

# zombie survival
def zombie(x, y, s):
    return (f'<g transform="translate({x},{y}) scale({s})">' + circ(0, 6, 24, "#000", 'opacity=".35"') + path("M-14 -4 L-20 -34", "#6fbf5a", 9)
            + path("M14 -4 L20 -34", "#6fbf5a", 9) + circ(0, 0, 21, "#7ed368") + circ(-8, -7, 5, "#ff2f45") + circ(8, -7, 5, "#ff2f45") + "</g>")
b = "".join(circ(random.randint(0,480), random.randint(0,300), random.randint(8,40), "#1f3a2b", 'opacity=".5"') for _ in range(30))
b += path("M240 178 L400 90", "#ffe27a", 5, extra='stroke-dasharray="26 16"') + circ(240, 178, 30, "#3aa7ff") + path("M250 170 L290 148", "#d9deea", 13) + circ(240,178,13,"#ffd2a6")
b += zombie(90, 120, 1.2) + zombie(120, 245, 1) + zombie(400, 90, 1.1) + zombie(380, 232, 1.45) + zombie(250, 85, .8)
save("zombie-survival", "#132a22", "#06100c", b, "ZOMBIE SURVIVAL")

# basketball
b = rect(0, 232, 480, 68, "#b56a2f") + "".join(rect(x, 232, 2, 68, "#8d4f20") for x in range(0, 480, 40))
b += rect(350, 55, 90, 70, "#dfe8ff", 6, 'opacity=".92"') + rect(378, 85, 34, 28, "none", 0, 'stroke="#ff5a36" stroke-width="4"')
b += rect(436, 90, 14, 145, "#3a4266") + path("M322 122 H392", "#ff5a36", 8) + path("M328 126 L338 172 L376 172 L386 126 M342 126 L364 172 M372 126 L350 172", "#fff", 2)
b += path("M120 210 Q225 20 356 108", "#fff", 3, extra='stroke-dasharray="4 12"')
b += circ(120, 196, 48, "#ff8a2a") + path("M72 196 H168 M120 148 V244 M86 162 Q122 196 86 230 M154 162 Q118 196 154 230", "#4a210a", 3)
save("basketball", "#1b2a6b", "#3b1c56", b, "BASKETBALL STARS")

# block puzzle
cols = ["#ff4d8d", "#22b8ff", "#8b5cf6", "#ffc94d", "#3ddc97"]
b = rect(118, 58, 244, 228, "#0a0d22", 14)
for r in range(7):
    for c in range(8):
        filled = r > 3 and not (r == 4 and c in (2, 3, 6)) or (r == 3 and c in (0, 1))
        col = random.choice(cols) if filled else "#1a2045"
        b += rect(126 + c * 29, 63 + r * 31, 26, 28, col, 5)
for i, (x, y) in enumerate([(46,110),(46,139),(46,168),(75,168)]): b += rect(x, y, 26, 26, "#3ddc97", 5)
for x, y in [(385,130),(414,130),(385,159),(414,159)]: b += rect(x, y, 26, 26, "#ffc94d", 5)
save("block-puzzle", "#2a1b63", "#0d1233", b, "BLOCK PUZZLE")

# snake
b = "".join(rect(x, 0, 1, 300, "#1d5a4a") for x in range(0, 480, 30)) + "".join(rect(0, y, 480, 1, "#1d5a4a") for y in range(0, 300, 30))
for i in range(30):
    t = i / 29
    x, y = 50 + 320 * t, 190 + 62 * math.sin(t * 7.5)
    b += circ(round(x), round(y), round(11 + 10 * t), f"hsl({150 + 60 * t},85%,55%)")
hx, hy = 370, round(190 + 62 * math.sin(7.5))
b += circ(hx+6, hy-8, 6, "#fff") + circ(hx+8, hy-8, 3, "#000") + path(f"M{hx+20} {hy} l24 0 l8 -6 m-8 6 l8 6", "#ff4d6d", 3)
b += circ(420, 130, 17, "#ff4d6d") + path("M420 114 q2 -12 12 -14", "#3ddc97", 4) + circ(130, 82, 11, "#ffc94d")
save("snake", "#0b3b36", "#041b1d", b, "SNAKE EVOLUTION")

# penalty
b = "".join(rect(0, 150 + i * 30, 480, 30, "#1f8a45" if i % 2 else "#1b7a3d") for i in range(5))
b += "".join(circ(random.randint(0,480), random.randint(55,140), 3, random.choice(cols), 'opacity=".55"') for _ in range(260))
b += "".join(path(f"M{x} 80 V205", "#cfd8ff", 1) for x in range(90, 400, 16)) + "".join(path(f"M90 {y} H390", "#cfd8ff", 1) for y in range(90, 205, 16))
b += path("M90 207 V78 H390 V207", "#fff", 8)
b += path("M215 170 L180 122 M255 160 L300 116", "#ffc94d", 13) + path("M235 160 L232 205", "#ffc94d", 30) + circ(238, 132, 17, "#ffd2a6") + path("M228 205 L212 238 M240 205 L262 236", "#111a3a", 12)
b += circ(172, 114, 10, "#fff") + circ(304, 108, 10, "#fff")
b += circ(322, 250, 28, "#fff") + poly([(322,238),(334,247),(329,261),(315,261),(310,247)], "#111") + path("M250 288 Q290 282 305 266", "#fff", 4)
save("penalty", "#0c1440", "#1b2c6e", b, "PENALTY CHALLENGE")

# drift
def topcar(x, y, a, color):
    return (f'<g transform="translate({x},{y}) rotate({a})">' + rect(-34,-19,68,38,color,11) + rect(-10,-15,26,30,"#0d1430",5)
            + rect(-30,-3,62,6,"#fff",0,'opacity=".8"') + rect(30,-15,5,8,"#fff5b0") + rect(30,7,5,8,"#fff5b0") + "</g>")
road = "M-30 250 C90 260 110 90 240 100 S370 260 510 150"
b = path(road, "#e8e8f4", 112) + path(road, "#ff4d5e", 112, extra='stroke-dasharray="20 20"') + path(road, "#2c2f45", 94)
b += path("M60 225 C130 180 150 112 240 108 M70 250 C150 215 165 135 252 132", "#0b0b12", 7, extra='opacity=".65"')
b += "".join(circ(random.randint(70,150), random.randint(190,260), random.randint(8,20), "#cfd3ea", 'opacity=".25"') for _ in range(14))
b += topcar(262, 122, 38, "#8b5cf6") + topcar(420, 196, -32, "#ffb020")
save("drift", "#14502f", "#0b2b1c", b, "DRIFT LEGENDS")

# tower defense
route = "M-20 100 H130 V230 H300 V110 H500"
b = path(route, "#8a6b43", 46) + path(route, "#b8925c", 36)
def tower(x, y, c):
    return rect(x-24, y-24, 48, 48, "#39415f", 10) + circ(x, y, 16, c) + path(f"M{x} {y} L{x+22} {y-20}", "#e9ecf8", 9)
b += tower(72, 180, "#22b8ff") + tower(208, 168, "#ff7a3d") + tower(362, 190, "#8b5cf6") + tower(210, 278, "#3ddc97")
b += "".join(circ(x, y, 14, "#ff4d6d") + rect(x-14, y-24, 28, 5, "#3ddc97") for x, y in [(30,100),(95,100),(130,160),(180,230),(300,170)])
b += path("M95 165 L125 165", "#ffe27a", 5) + rect(420, 70, 46, 62, "#aab4dd", 4) + poly([(414,72),(443,44),(472,72)], "#8b5cf6")
save("tower-defense", "#2f6b3a", "#173d29", b, "TOWER DEFENSE")

# red ball
b = circ(400, 70, 34, "#fff3a8") + "".join(circ(x, y, r, "#fff", 'opacity=".8"') for x, y, r in [(90,90,22),(115,82,30),(143,92,21),(270,65,18),(292,60,24),(314,68,17)])
b += path("M0 230 Q120 140 250 230 T480 210 V300 H0 Z", fill="#5fc56b")
for x, w in [(0,170),(215,120),(385,95)]:
    b += rect(x, 240, w, 60, "#8a5630") + rect(x, 240, w, 14, "#3fa34d")
b += "".join(poly([(x,296),(x+11,268),(x+22,296)], "#d7dcec") for x in [171,193,337,360])
b += circ(188, 160, 40, "#ff3b4d") + circ(176, 148, 9, "#fff") + circ(204, 148, 9, "#fff") + circ(179, 149, 4, "#111") + circ(207, 149, 4, "#111") + path("M174 172 q16 12 30 -2", "#5a0a12", 4)
b += "".join(circ(x, y, 13, "#ffc94d", 'stroke="#b97d00" stroke-width="4"') for x, y in [(268,185),(305,165),(342,185)])
b += path("M438 240 V150", "#e9ecf8", 6) + poly([(440,152),(478,166),(440,182)], "#8b5cf6")
save("red-ball", "#4aa8ff", "#bfe6ff", b, "RED BALL ADVENTURE")

# space shooter
def ship(x, y, s, c, flip=1):
    return (f'<g transform="translate({x},{y}) scale({s},{s*flip})">' + poly([(0,-40),(12,-6),(38,20),(10,14),(0,24),(-10,14),(-38,20),(-12,-6)], c)
            + circ(0, -8, 7, "#c9f3ff") + poly([(-7,22),(0,46),(7,22)], "#ffb020") + "</g>")
b = stars(90) + circ(410, 230, 66, "#5b2fa8") + '<ellipse cx="410" cy="230" rx="112" ry="20" fill="none" stroke="#c9a7ff" stroke-width="5" opacity=".6"/>'
b += ship(150, 228, 1.35, "#22b8ff") + ship(300, 100, 1.6, "#ff4d6d", -1) + ship(85, 100, .7, "#ffb020", -1) + ship(410, 85, .7, "#ffb020", -1)
b += path("M136 170 L136 132 M165 170 L165 132", "#7df9ff", 6) + path("M300 176 L296 200 M325 165 L338 188", "#ff7aa8", 6)
save("space-shooter", "#070a26", "#1a0b3b", b, "SPACE SHOOTER")

(ROOT / "assets/icons/logo.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8b5cf6"/><stop offset="1" stop-color="#22b8ff"/></linearGradient></defs>'
    '<rect width="64" height="64" rx="17" fill="url(#g)"/><path d="M23 16 L50 32 L23 48 Z" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><circle cx="15" cy="32" r="4" fill="#fff"/></svg>', encoding="utf-8")
print("art generated")
