# Round 12: mirror reflections, done in camera

For Gemini (Nano Banana). Attach the drink's real photo as the reference each time so the jar, the KAFNEO print and the toppings stay exact. One image per prompt, square 1:1. These are full scenes, not cutouts, so no green background. Leave the lower left quarter calm and free of objects: the drink name and line get added afterwards.

Why a prompt and not an edit: a real reflection on a flat mirror is seen from a different angle than the drink itself. From a camera a little above the mirror, the reflection shows the underside of the jar's base and the jar leaning away at the same tilt as the real one. A flipped copy of a photo can't show that view, because the photo never saw the underside.

## The base prompt

Use the reference image for the exact jar, drink and toppings. Product photograph of this one drink standing upright on a large flat rectangular mirror that lies on the ground outdoors. The camera is low, about 15 degrees above the mirror surface, looking slightly down, with a 50 mm lens. The base of the jar rests directly on the glass with no gap and no floating: a thin dark contact line where the glass base meets the mirror. Below it, the mirror shows the complete reflection of the jar, from the base all the way to the top of the toppings, upside down, touching the real jar at the base. The reflection is in true perspective from this camera: you can see the underside of the jar's thick glass base in the reflection, the reflection is the same size as the jar, and it leans at exactly the same angle. The mirror also reflects a bright [SKY] sky, so the drink appears to float in the sky with its reflection beneath it. The edges of the mirror are out of frame. Soft natural daylight from the upper left, crisp focus on the jar, the reflection very slightly darker and cooler than the jar, as a real mirror makes it. Keep the KAFNEO print on the jar readable on the real jar and correctly mirrored in the reflection. No other text, no hands, no props on the mirror. Leave a band of empty mirror below the reflected toppings, about a tenth of the frame, and keep the mirror's edges and the ground fully out of frame. Leave the lower left quarter of the frame clear for text.

Swap [SKY] per drink using the list below. Keep everything else word for word.

## Per drink

**M1. Coquito Latte, iced**, save as `mirror_coquito`: reference `coquito-latte`. [SKY] = soft blue with white clouds and a string of warm fairy lights crossing the top edge.

**M2. Brown Sugar Bay Leaf Latte, iced**, save as `mirror_bayleaf`: reference `iced_bayleaf`. [SKY] = clear blue with a palm frond edging in from the right. Make sure the dark brown sugar layer at the bottom of the jar shows in the reflection too, right where the two bases meet.

**M3. Cinnamon Dulce Latte, iced**, save as `mirror_dulce`: reference `iced_dulce`. [SKY] = warm peach sunset with soft pink clouds.

**M4. Peppermint Mocha, iced**, save as `mirror_peppermint`: reference `iced_peppermint`. [SKY] = deep blue dusk with a string of warm fairy lights crossing the top edge.

**M5. Sorrel Spritzer, iced**, save as `mirror_sorrel`: reference `iced_sorrel`. [SKY] = bright blue with white clouds. The dried orange wheel on the rim must appear in the reflection at the bottom.

**M6. Sorrel Matcha, iced**, save as `mirror_sorrelmatcha`: reference `iced_sorrelmatcha`. [SKY] = pale blue with high white clouds. The ruby, milk and green layers must read in the same order, mirrored, in the reflection.

## Pairs

For a pair, attach both references and change the first sentence of the base prompt to: "Product photograph of these two drinks standing upright on a large flat rectangular mirror, the first on the left and slightly further back, the second on the right and slightly closer, both the same real size." Then add: "Each jar has its own complete reflection touching its own base."

**P1. Cinnamon Dulce and Peppermint Mocha**, save as `mirror_pair_dulce_peppermint`: [SKY] = deep blue dusk with fairy lights.

**P2. Coquito and Sorrel Spritzer**, save as `mirror_pair_coquito_sorrel`: [SKY] = clear blue with a palm frond from the right.

**P3. Bay Leaf and Cinnamon Dulce**, save as `mirror_pair_bayleaf_dulce`: [SKY] = warm peach sunset.

## Approved

M5 Sorrel Spritzer came back right on the first try (base seated, underside of the base visible in the reflection, print mirrored in the right order). Finished with `mirror_real.py sorrel`. Use it as the standard for the rest.

## If a render comes back wrong

Ask for a fix in the same chat rather than starting over. The usual misses and the line to send:

The jar floats above the mirror: "The base must sit directly on the mirror. No gap between the jar and its reflection."
The reflection is cut off: "Show the full reflection down to the reflected toppings, nothing cropped."
The reflection is just a flipped copy: "Show the reflection from below, as a real mirror would: the underside of the glass base must be visible in the reflection."
The KAFNEO print is garbled: "Keep the KAFNEO lettering exactly as in the reference image."

Send me the ones you like and I'll add the name and line in the house style and cut the 6 second clips from them.
