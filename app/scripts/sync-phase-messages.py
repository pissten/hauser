#!/usr/bin/env python3
"""Add phase 2–4 message keys and write a complete Norwegian (nb) catalog."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "messages"
SCHEMA = "https://inlang.com/schema/inlang-message-format"

NEW = {
    "settings_device_camera_card": {
        "de": "Tabletkamera",
        "en": "Tablet camera",
        "nb": "Nettbrettkamera",
    },
    "settings_device_camera_hint": {
        "de": "Dieses Panel sendet ein MJPEG-Bild an Hauser. Home Assistant liest es als Generic Camera — nur solange die Seite offen ist.",
        "en": "This panel sends an MJPEG feed to Hauser. Home Assistant reads it as a Generic Camera — only while the page is open.",
        "nb": "Dette panelet sender et MJPEG-bilde til Hauser. Home Assistant leser det som Generic Camera — bare så lenge siden er åpen.",
    },
    "settings_device_camera_master": {
        "de": "Kamera dieses Geräts teilen",
        "en": "Share this device’s camera",
        "nb": "Del kameraet på denne enheten",
    },
    "settings_device_camera_master_sub": {
        "de": "Nur auf diesem Gerät, nicht vom Start weg",
        "en": "On this device only, not from boot",
        "nb": "Bare på denne enheten, ikke fra oppstart",
    },
    "settings_device_camera_facing": {
        "de": "Kamera",
        "en": "Camera",
        "nb": "Kamera",
    },
    "settings_device_camera_facing_front": {
        "de": "Vorderseite",
        "en": "Front",
        "nb": "Forside",
    },
    "settings_device_camera_facing_back": {
        "de": "Rückseite",
        "en": "Back",
        "nb": "Bakside",
    },
    "settings_device_camera_url": {
        "de": "Stream-URL",
        "en": "Stream URL",
        "nb": "Strøm-URL",
    },
    "settings_device_camera_url_copy": {
        "de": "URL kopieren",
        "en": "Copy URL",
        "nb": "Kopier URL",
    },
    "settings_device_camera_url_copied": {
        "de": "Kopiert",
        "en": "Copied",
        "nb": "Kopiert",
    },
    "settings_device_camera_ha_hint": {
        "de": "In Home Assistant eine Generic Camera anlegen. Stream-URL oben eintragen; das Standbild ist dieselbe Adresse mit /still vor dem Fragezeichen. Ohne Token in der URL gibt es kein Bild.",
        "en": "Create a Generic Camera in Home Assistant. Use the stream URL above; the still image is the same address with /still before the question mark. Without the token in the URL there is no picture.",
        "nb": "Opprett et Generic Camera i Home Assistant. Bruk strøm-URL-en over; stillbildet er samme adresse med /still før spørsmålstegnet. Uten token i URL-en kommer det ikke noe bilde.",
    },
    "settings_device_camera_https_hint": {
        "de": "Die Tabletkamera braucht im Browser HTTPS — oder dass das Gerät die Adresse als sicher behandelt (Kiosk).",
        "en": "The tablet camera needs HTTPS in the browser — or that the device treats this address as secure (kiosk).",
        "nb": "Nettbrettkameraet trenger HTTPS i nettleseren — eller at enheten behandler adressen som sikker (kiosk).",
    },
    "settings_device_camera_status_idle": {
        "de": "Bereit. Schalter einschalten, dann die URL in Home Assistant eintragen.",
        "en": "Ready. Turn the switch on, then paste the URL in Home Assistant.",
        "nb": "Klar. Slå på bryteren, og lim inn URL-en i Home Assistant.",
    },
    "settings_device_camera_status_live": {
        "de": "Kamera sendet",
        "en": "Camera is sending",
        "nb": "Kameraet sender",
    },
    "settings_device_camera_status_denied": {
        "de": "Kamerazugriff wurde verweigert",
        "en": "Camera access was denied",
        "nb": "Kameratilgang ble avvist",
    },
    "settings_device_camera_status_error": {
        "de": "Kamera nicht verfügbar",
        "en": "Camera unavailable",
        "nb": "Kameraet er ikke tilgjengelig",
    },
    "settings_entry_device_camera_label": {
        "de": "Tabletkamera",
        "en": "Tablet camera",
        "nb": "Nettbrettkamera",
    },
    "sys_ambient_photos_card": {
        "de": "Fotohintergrund",
        "en": "Photo background",
        "nb": "Fotobakgrunn",
    },
    "sys_ambient_photos_hint": {
        "de": "Eigene Bilder aus Home Assistant config/www/screensaver (index.json). Fehlen sie, wechselt Hauser auf Picsum.",
        "en": "Your own pictures from Home Assistant config/www/screensaver (index.json). If they are missing, Hauser falls back to Picsum.",
        "nb": "Egne bilder fra Home Assistant config/www/screensaver (index.json). Mangler de, bruker Hauser Picsum.",
    },
    "sys_ambient_photos_toggle": {
        "de": "Fotos im Standby",
        "en": "Photos on standby",
        "nb": "Bilder i hvilemodus",
    },
    "sys_ambient_photos_toggle_hint": {
        "de": "Unter Uhr und Kalender, über der Fläche. In der Tiefnacht aus.",
        "en": "Under the clock and calendar, above the surface. Off in deep night.",
        "nb": "Under klokke og kalender, over flaten. Av i dyp natt.",
    },
    "sys_ambient_photos_interval": {
        "de": "Wechsel alle {minutes} Minuten",
        "en": "Change every {minutes} minutes",
        "nb": "Bytt hver {minutes} minutter",
    },
    "sys_ambient_photos_source_ha": {
        "de": "Bilder aus Home Assistant",
        "en": "Pictures from Home Assistant",
        "nb": "Bilder fra Home Assistant",
    },
    "sys_ambient_photos_source_picsum": {
        "de": "Keine eigenen Bilder — Picsum als Rückfall",
        "en": "No pictures of your own — Picsum as fallback",
        "nb": "Ingen egne bilder — Picsum som reserve",
    },
    "settings_entry_ambient_photos_label": {
        "de": "Fotohintergrund",
        "en": "Photo background",
        "nb": "Fotobakgrunn",
    },
    "ambient_trend_rising": {
        "de": ", steigt",
        "en": ", rising",
        "nb": ", stiger",
    },
    "ambient_trend_falling": {
        "de": ", fällt",
        "en": ", falling",
        "nb": ", synker",
    },
    "ambient_trend_steady": {
        "de": ", gleichbleibend",
        "en": ", steady",
        "nb": ", uendret",
    },
    "ambient_windows_open_one": {
        "de": "Fenster offen",
        "en": "Window open",
        "nb": "Vindu åpent",
    },
    "ambient_windows_open_many": {
        "de": "{count} Fenster offen",
        "en": "{count} windows open",
        "nb": "{count} vinduer åpne",
    },
    "ambient_temp_outdoor": {
        "de": "Außen {temp} Grad{trend}",
        "en": "Outside {temp} degrees{trend}",
        "nb": "Ute {temp} grader{trend}",
    },
    "ambient_temp_indoor": {
        "de": "Innen {temp} Grad{trend}",
        "en": "Inside {temp} degrees{trend}",
        "nb": "Inne {temp} grader{trend}",
    },
    "ambient_week_label": {
        "de": "Familientermine der kommenden Tage",
        "en": "Family events in the coming days",
        "nb": "Familieavtaler de kommende dagene",
    },
    "ambient_hero_label": {
        "de": "Kommentar zum heutigen Tag",
        "en": "Comment on today",
        "nb": "Kommentar til dagen i dag",
    },
    "ambient_reminders_label": {
        "de": "Offene Erinnerungen",
        "en": "Open reminders",
        "nb": "Åpne påminnelser",
    },
    "ambient_now": {
        "de": "Jetzt · {time}",
        "en": "Now · {time}",
        "nb": "Nå · {time}",
    },
}


def load(locale: str) -> dict:
    return json.loads((ROOT / f"{locale}.json").read_text(encoding="utf-8"))


def dump(locale: str, data: dict) -> None:
    (ROOT / f"{locale}.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def add_new_keys() -> None:
    for locale in ("de", "en", "fr", "it", "pt", "pl"):
        data = load(locale)
        for key, variants in NEW.items():
            data[key] = variants.get(locale, variants["en"])
        dump(locale, data)


if __name__ == "__main__":
    add_new_keys()
    print("added", len(NEW), "keys")
