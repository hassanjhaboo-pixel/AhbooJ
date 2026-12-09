"""Merge the Google Maps and Firecrawl social finds into one tiered lead sheet.

Run: python3 leads/build.py  ->  writes leads/nail-tech-leads.csv
"""
import csv
import re
from pathlib import Path

HERE = Path(__file__).parent
TIER = {'1': '1 Established', '2': '2 Mid', '3': '3 Newbie'}
FOCUS = {'N': 'Nails', 'S': 'Spa or beauty bar (does nails)'}
REGION = {'C': 'Central', 'E': 'East-West Corridor'}
PITCH = {
    '1 Established': 'Already has volume. Sell repeat rate: referral loop and win back clients who went quiet.',
    '2 Mid': 'Growing. Sell the 21-day rebook nudge and a stamp card that turns one-timers into regulars.',
    '3 Newbie': 'Building a base. Founding price, plus tidy the brand (bio, booking link, logo) before the card.',
}

# Brand reads from the Firecrawl scrapes, plus handles the social search matched to a Maps listing.
NOTES = {
    'Totally Polished The Nail Bar': 'Scraped site: "luxury ritual" positioning, books on Fresha, sells gift certificates. No loyalty or referral offer anywhere on the site. 3.8 stars on 93 reviews, so retention and experience is the opening. IG @tpnailbar',
    'Zi Luxury Spa': 'Scraped site (Wix): Gel X, BIAB, acrylic, birthday and couples packages. No loyalty programme on the site.',
    'Miami Nail Bar TT': 'Scraped site is a Shopify store still titled "My Store" and showed a third-party app error. Easy brand clean-up pitch before the card.',
    'Chez La Beauté': '3.9 stars on 107 reviews; no phone on Maps, reach through the website.',
    'Cuties Nails': 'IG @cuties_nails._ bills itself as "Trinidad Pro Nail Artist & Educator" and trains students. Bigger than its review count suggests.',
    'Glaez Nails': 'IG @glaez.nails; trained at Salon and Beauty Academy of T&T.',
    'The Nail Elixir TT': 'IG @nailelixirtt: Gel X, gel polish, acrylic, BIAB, custom press-ons, Mon to Sat.',
    'Nails By Whitney': 'IG @nailsbywhitney_ lists 48 Green St, Arima, and runs a nail supply page too. Appointments only.',
    'Design Nails Enhancement and Spa': 'IG @design_nails_enhancement, about 339 followers.',
    'Posh Nail Bar': 'IG @poshnailbar.tt',
    'Alma The Beauty Bar': 'IG @wearealmatrinidad: nail bar plus lash studio plus coffee bar, "BIAB experts", 7 years in.',
    'Boujiee Salon': 'IG @boujieesalon_: "luxurious in lifestyle yet humble in character", books online.',
    'Champagne Nails & Beauty Ltd': 'IG @champagnenailsandbeautytt; IG lists 2nd floor, Excellent City Centre Mall.',
    'Beauty Fairys': 'IG @beauty_fairystt; also sells nail supplies.',
    'T’s Nail Haven': 'IG @ts_nail_haven: WhatsApp only, appointments only.',
    'The Beauty Central': 'IG @beautycentral.tt: acrylic, Gel X, BIAB, waxing, Mon to Sat.',
    'Omisnails': 'TikTok @omisnails_official_ (acrylic, Gel X, pedicures).',
    'Dee Smith Beauty Experts (D\' Gel Nails Queen)': 'IG bio says the owner also runs a dessert brand.',
    'Indra’s Salon': 'General salon; check that nails is a real service line before pitching.',
    'Lunas Esthetics': 'From the first Chaguanas Maps search; address and phone not captured.',
    'Brushed Wonders Salon and Spa': 'Maps lists a US (631) number; confirm the local line.',
    'The House Of Aesthetics Spa & Hair Salon': 'Second branch of The House Of Aesthetics Spa (Arouca); 2.6 stars here.',
}

FIELDS = ['tier', 'name', 'focus', 'region', 'town', 'google_reviews', 'rating', 'presence',
          'link', 'phone', 'address', 'notes', 'pitch_angle', 'found_via', 'maps_url']


def presence(url: str) -> str:
    u = url.lower()
    if not u:
        return 'Maps only'
    for key, label in [('instagram', 'Instagram'), ('facebook', 'Facebook'), ('tiktok', 'TikTok'),
                       ('wa.me', 'WhatsApp link'), ('linktr', 'Linktree'), ('fresha', 'Fresha booking'),
                       ('setmore', 'Setmore booking'), ('heygoldie', 'Goldie booking'),
                       ('gettimely', 'Timely booking'), ('as.me', 'Acuity booking'),
                       ('bookedtt', 'BookedTT booking'), ('mywaymore', 'Directory listing'),
                       ('sites.google', 'Free Google site')]:
        if key in u:
            return label
    return 'Own website'


def phone(p: str) -> str:
    return f'(868) {p}' if re.fullmatch(r'\d{3}-\d{4}', p) else p


rows = []
for line in (HERE / 'raw/maps.tsv').read_text().splitlines():
    t, name, f, r, town, rev, rating, link, ph, addr, pid = line.split('\t')
    tier = TIER[t]
    rows.append(dict(tier=tier, name=name, focus=FOCUS[f], region=REGION[r], town=town,
                     google_reviews=int(rev), rating=rating, presence=presence(link), link=link,
                     phone=phone(ph), address=addr, notes=NOTES.get(name, ''), pitch_angle=PITCH[tier],
                     found_via='Google Maps',
                     maps_url=f'https://www.google.com/maps/place/?q=place_id:{pid}' if pid else ''))

for line in (HERE / 'raw/social.tsv').read_text().splitlines():
    t, name, f, r, town, link, ph, note = line.split('\t')
    tier = TIER[t]
    rows.append(dict(tier=tier, name=name, focus=FOCUS[f], region=REGION[r], town=town,
                     google_reviews='', rating='', presence=presence(link), link=link,
                     phone=phone(ph), address='', notes=note + ' (not on Google Maps)',
                     pitch_angle=PITCH[tier], found_via='Firecrawl search', maps_url=''))

rows.sort(key=lambda x: (x['tier'], x['region'], -(x['google_reviews'] or 0), x['name']))
with open(HERE / 'nail-tech-leads.csv', 'w', newline='', encoding='utf-8-sig') as fh:
    w = csv.DictWriter(fh, fieldnames=FIELDS)
    w.writeheader()
    w.writerows(rows)

from collections import Counter
print(len(rows), 'leads')
for k, v in sorted(Counter((x['tier'], x['region']) for x in rows).items()):
    print(f'  {k[0]:14} {k[1]:20} {v}')
print('nail-focused:', sum(x['focus'] == 'Nails' for x in rows))
