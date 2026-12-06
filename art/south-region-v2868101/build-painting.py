"""Bake the village detail layer into the original southern painting at its map coordinates."""
from pathlib import Path

from PIL import Image

ART = Path(__file__).resolve().parent
SITE = ART.parents[1] / "xiantu-v2831-scroll"


def main():
    with Image.open(ART / "source.png") as master:
        panorama = master.convert("RGBA")
    with Image.open(ART / "village-stream-eaves.png") as detail:
        panorama.alpha_composite(detail.convert("RGBA"), dest=(435, 76))
    panorama.convert("RGB").save(SITE / "south-panorama-v2868101.webp", quality=88, method=6)


if __name__ == "__main__":
    main()
