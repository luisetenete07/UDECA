#!/usr/bin/env python3
"""
Todas las versiones del logo, a partir de una sola imagen.

    python3 scripts/hacer-logos.py        (necesita Pillow y numpy)

`assets/logo-original.png` es el logo tal como lo pasó Luis: la S de SENSE en
blanco, con sus sombras, sobre negro puro. De ahí sale lo demás:

 - SIN FONDO (assets/emblema.png), para dentro de la app. Es un croma exacto:
   el fondo es negro puro, así que cada píxel pasa a ser blanco con tanta
   opacidad como luz tenía. Puesto sobre negro da la imagen original, y sobre
   un gris oscuro conserva las sombras en vez de llevar un recuadro.
 - SOBRE NEGRO, para los iconos. Centrado y con aire: Android los recorta en
   círculo (y garantiza el 80 % del centro), y las puntas de la S son finas.
 - EN UN CÍRCULO NEGRO, para lo que va sobre claro: el PDF y la pestaña del
   navegador. Blanco sobre una hoja blanca no se vería.

 - LA CINTA GRANDE (assets/cinta.webp), para el fondo de las pantallas. El logo
   original mide 400 px y ampliado salía borroso y dentado: se amplía cuatro
   veces y se afila cada borde entre SU claro y SU oscuro, para no romper los
   pliegues, que son sombras suaves. Va sobre negro puro, el de la app.

En lo muy pequeño (la pestaña) se aclaran las sombras: a 16 px las puntas y los
pliegues oscuros desaparecían y quedaban dos manchas sueltas.
"""
import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
ASSETS = RAIZ / 'assets'
PUBLIC = RAIZ / 'public'
LANCZOS = Image.LANCZOS


def recortada():
    """La opacidad del logo (0-255), recortada a lo que se ve y centrada."""
    luz = np.asarray(Image.open(ASSETS / 'logo-original.png').convert('L')).astype(float)
    luz[luz < 4] = 0
    ys, xs = np.where(luz > 8)
    return Image.fromarray(luz[ys.min():ys.max() + 1, xs.min():xs.max() + 1].astype('uint8'), 'L')


S = recortada()


def marca(alto, realce=1.0):
    """La S a ese alto. `realce` < 1 aclara las sombras (para tamaños mínimos)."""
    ancho = round(alto * S.width / S.height)
    m = S.resize((ancho, alto), LANCZOS)
    if realce != 1.0:
        m = Image.fromarray((255 * (np.asarray(m) / 255.0) ** realce).round().astype('uint8'), 'L')
    return m


def lienzo(lado, parte, fondo=None, circulo=False, realce=1.0):
    """
    Un cuadrado de `lado` con la S ocupando `parte` del alto.
    fondo None: transparente. circulo: negro solo dentro del círculo.
    """
    m = marca(round(lado * parte), realce)
    opacidad = Image.new('L', (lado, lado), 0)
    opacidad.paste(m, ((lado - m.width) // 2, (lado - m.height) // 2))
    if fondo is None and not circulo:
        out = Image.new('RGBA', (lado, lado), (255, 255, 255, 0))
        out.putalpha(opacidad)
        return out
    # Sobre negro, la luz es la propia opacidad.
    out = Image.merge('RGB', (opacidad,) * 3)
    if circulo:
        k = 4
        borde = Image.new('L', (lado * k, lado * k), 0)
        ImageDraw.Draw(borde).ellipse((0, 0, lado * k - 1, lado * k - 1), fill=255)
        out.putalpha(borde.resize((lado, lado), LANCZOS))
    return out


def guarda(img, ruta):
    img.save(ruta, optimize=True)
    print(f'{ruta.relative_to(RAIZ)}  {img.size[0]}×{img.size[1]}  {ruta.stat().st_size // 1024} KB')


def en_texto(img):
    b = io.BytesIO()
    img.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()


def suave(x, s):
    """Desenfoque gaussiano en coma flotante (Pillow lo redondea a 8 bits y hace escalones)."""
    r = int(s * 3) + 1
    k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()

    def pasa(v):
        return np.convolve(np.pad(v, r, mode='edge'), k, 'valid')

    return np.apply_along_axis(pasa, 1, np.apply_along_axis(pasa, 0, x))


def cinta(ancho_final):
    """La cinta del logo a gran tamaño, sobre negro puro."""
    k = 4
    luz = np.asarray(Image.open(ASSETS / 'logo-original.png').convert('L')).astype('float32')
    luz[luz < 5] = 0
    ys, xs = np.where(luz > 8)
    luz = luz[max(ys.min() - 12, 0):ys.max() + 13, max(xs.min() - 12, 0):xs.max() + 13]
    grande = Image.fromarray(luz, 'F').resize((luz.shape[1] * k, luz.shape[0] * k), Image.BICUBIC)
    v = np.clip(suave(np.asarray(grande).astype(float), 3.1), 0, 255)
    imagen = Image.fromarray(v.astype('uint8'))
    claro = suave(np.asarray(imagen.filter(ImageFilter.MaxFilter(17))).astype(float), 3)
    oscuro = suave(np.asarray(imagen.filter(ImageFilter.MinFilter(17))).astype(float), 3)
    salto = np.maximum(claro - oscuro, 1)
    t = np.clip(((v - oscuro) / salto - .32) / .36, 0, 1)
    afilada = oscuro + salto * t * t * (3 - 2 * t)
    # Solo donde hay un borde de verdad: las sombras suaves se quedan como están.
    hay_borde = np.clip((salto - 26) / 50, 0, 1)
    v = v * (1 - hay_borde) + afilada * hay_borde
    # El grano fino del original, más en los medios tonos.
    grano = suave(np.random.default_rng(3).normal(0, 1, v.shape), .75)
    tono = np.clip(v / 255, 0, 1)
    v += grano / grano.std() * 15 * np.sqrt(tono * (1 - tono)) * (tono > .015)
    out = Image.fromarray(np.clip(v, 0, 255).astype('uint8'))
    return out.resize((ancho_final, round(ancho_final * out.height / out.width)), LANCZOS)


# Lo que ocupa la S de alto en los iconos: la punta más lejana queda dentro del
# círculo del 80 % que Android garantiza al recortar.
EN_ICONO = 0.66
# El icono adaptable de Android recorta más (66 de 108).
EN_ADAPTABLE = 0.53

# Dentro de la app
m = marca(S.height)
sin_fondo = Image.new('RGBA', m.size, (255, 255, 255, 0))
sin_fondo.putalpha(m)
guarda(sin_fondo, ASSETS / 'emblema.png')

# El fondo de las pantallas
c = cinta(1400).convert('RGB')
c.save(ASSETS / 'cinta.webp', quality=84, method=6)
print(f'assets/cinta.webp  {c.size[0]}×{c.size[1]}  {(ASSETS / "cinta.webp").stat().st_size // 1024} KB')

# Iconos
for ruta, lado in [(ASSETS / 'icon.png', 1024), (ASSETS / 'splash-icon.png', 1024)]:
    guarda(lienzo(lado, EN_ICONO, fondo='negro').convert('RGB'), ruta)
for lado in (180, 192, 512):
    guarda(lienzo(lado, EN_ICONO, fondo='negro').convert('RGB'), PUBLIC / f'sense-{lado}.png')
guarda(lienzo(512, EN_ADAPTABLE), ASSETS / 'android-icon-foreground.png')
guarda(lienzo(432, EN_ADAPTABLE, realce=0.6), ASSETS / 'android-icon-monochrome.png')
guarda(lienzo(48, 0.80, circulo=True, realce=0.55), ASSETS / 'favicon.png')

# Incrustados
(RAIZ / 'lib' / 'emblema.ts').write_text(
    f"""// El logo de SENSE embebido (data URI), para dibujarlo en las tarjetas (canvas) y
// en los PDF sin depender de cómo resuelva los assets cada plataforma.
//
// NO SE EDITA A MANO: lo escribe scripts/hacer-logos.py desde
// assets/logo-original.png, igual que los iconos.

/** Sin fondo, en blanco: para lo que va sobre negro. */
export const EMBLEMA_DATA_URI =
  "{en_texto(lienzo(256, 0.96))}";

/** En un círculo negro: para el papel (los PDF), donde el blanco no se vería. */
export const EMBLEMA_EN_CIRCULO_DATA_URI =
  "{en_texto(lienzo(192, 0.72, circulo=True))}";
"""
)
print(f'lib/emblema.ts  {(RAIZ / "lib/emblema.ts").stat().st_size // 1024} KB')

# Qué tan lejos llegan las puntas en un icono, para que nadie las corte sin querer.
o = np.asarray(lienzo(512, EN_ICONO).getchannel('A'))
ys, xs = np.where(o > 25)
print(f'La punta más lejana queda al {np.hypot(xs - 255.5, ys - 255.5).max() / 256:.0%} del radio (tope: 80 %)')
