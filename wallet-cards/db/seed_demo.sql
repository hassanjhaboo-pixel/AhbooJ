-- A demo business for trying the join page and card. Safe to run more than once.
-- Open /j/demo-nails after running it. Do not run this on a live client's data.
INSERT INTO businesses (slug, name, kind, plan, status, bg_color, fg_color, label_color,
                        whatsapp, instagram, address, hours)
VALUES ('demo-nails', 'Demo Nail Studio', 'beauty', 'plus', 'trial', '#1f3a32', '#ffffff', '#d8e6df',
        '18685550000', 'demonailstudio', 'Ariapita Avenue, Port of Spain', 'Tue to Sat, 9am to 6pm')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO programs (business_id, stamps_needed, reward_text, mid_stamp, mid_reward, head_start,
                      referral_bonus, levels_on, silver_perk, gold_perk, legacy_perk, signer)
SELECT id, 6, 'A free gel manicure', 3, '25% off nail art', 1,
       1, true, 'Free nail art on one finger', 'Priority booking on Saturdays', 'A free set on your birthday month', 'Kay'
FROM businesses WHERE slug = 'demo-nails'
ON CONFLICT (business_id) DO NOTHING;
