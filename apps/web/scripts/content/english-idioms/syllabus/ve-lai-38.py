"""38 tranh mực phải vẽ lại sau lần soát 10/12/2026 (thầy: «Vẽ lại cả 38»): 9 tranh không hợp trẻ em, 27 tranh không ra nghĩa, 2 tranh vẽ hỏng.

    python3 ve-lai-38.py <soat-tranh.json>      →  ve-lai-38.json  (đầu vào cho media/gen_thay.py và thay-tranh.ts)

Mô tả hình viết tay: một cảnh rõ nghĩa, không vũ khí, không máu, không chữ.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

SCENES = {
    # không hợp trẻ em
    "47.1": "A smiling fox gives a rabbit friend a warm hug while secretly reaching behind the rabbit's back to take the carrot cake out of her basket; the rabbit has not noticed",
    "58.3": "Three happy animal friends in party hats dance down an evening street under strings of warm lanterns, one holding a bright red balloon, colourful confetti in the air",
    "64.4": "On a running track one eager boy has already leapt far ahead of the starting line while two other children are still crouched waiting and the coach, flag still held down, looks surprised",
    "97.4": "A young squirrel jumps out of its school chair with one paw raised and mouth wide open, blurting out an answer while the owl teacher has barely opened her book and looks startled",
    "105.1": "A little girl looks earnestly into her friend's eyes, tracing a cross over her chest with one finger and raising her other open hand as she makes a solemn promise",
    "113.1": "Three furious hens stomp and flap their wings high in the air in loud protest in front of a surprised farmer who is holding an empty feed bucket",
    "126.6": "A very skinny lanky cat with big eyes and loose baggy fur sits beside a very round plump cat, as a kind child sets down a big bowl of food for the thin one",
    "146.3": "A sad boy sits on a bench holding his broken kite while another boy stands right in front of him, smugly showing off a perfect new kite",
    "158.3": "A puppy with drooping ears and teary eyes clutches its own drawing to its chest, deeply hurt, while another dog points at the drawing and laughs",
    # không ra nghĩa
    "2.5": "A woman points excitedly at a big beautiful full moon in the sky while the man beside her stares closely only at the tip of her pointing finger, looking puzzled",
    "8.6": "At a first meeting a big bear reaching out to shake hands accidentally steps right on a rabbit's foot; the rabbit hops with an annoyed face and the bear looks very embarrassed",
    "15.5": "Side view of a country road: a wooden two-wheeled cart stands in front on the left, and a brown horse stands behind it on the right, pushing the back of the cart with its nose; a farmer scratches his head",
    "19.6": "A drenched young cat sits shivering in a puddle in pouring rain, looking back with regret at the dry umbrella it left hanging on the doorknob",
    "21.1": "A nervous boy squeezes his eyes shut, grits his teeth and bravely lifts a spoonful of green broccoli to his mouth while his mother watches encouragingly",
    "30.2": "A puppy with a swollen pink nose walks in a very wide careful circle around a buzzing beehive on the ground, giving it a wise sideways glance",
    "45.2": "A small mouse politely asks a question and a grumpy bear snaps back, leaning forward with a huge open shouting mouth so that the mouse's ears and fur blow backwards",
    "57.3": "A friendly police officer in a blue uniform holds up one hand at a tidy town crossing while children and a line of ducks wait calmly and cars stop neatly in a row",
    "75.5": "A brave turtle stretches its very long neck far out of its shell to speak up in front of a circle of surprised animals who all stare at it",
    "81.1": "A boy throws a crumpled paper ball toward a waste basket and it flies far past, bouncing off the head of a sleeping cat; the boy slaps his forehead",
    "89.2": "In a noisy classroom where two children argue and wave their arms, a quiet girl sits very low behind her big open book with her head ducked, trying not to be noticed",
    "90.4": "A worried shopkeeper looks up from his outdoor fruit stand at huge black storm clouds rolling straight toward him, eyes wide as he realises what is coming",
    "92.2": "A delighted shopkeeper beams beside a glass jar overflowing with gold coins and tall neat stacks of coins growing on her counter",
    "119.5": "A whole family in the kitchen all busy baking cookies together: one rolls dough, one cuts star shapes, one carries a tray, flour everywhere",
    "121.1": "A man in a neat jacket smiles broadly at visitors at his front door while behind the door, out of their sight, his living room is a total mess with a leaking ceiling and buckets",
    "123.6": "At the end of a tug of war a small dog flies face first into the mud, letting go of the rope, while the big dog at the other end cheers",
    "131.2": "A mother cooking at the stove with her back turned points without looking straight at the little boy behind her who is sneaking a cookie from the jar; he freezes in astonishment",
    "132.3": "A girl with dripping wet hair tiptoes with a mischievous grin up behind her brother, holding a big water balloon to pay him back",
    "132.4": "Three cats stand in a triangle around one single fish on a plate, each frozen with a paw half raised, eyeing one another, nobody daring to move first",
    "132.6": "In the jungle a huge lion grabs a giant pile of bananas all for himself while small monkeys and a mouse back away with empty paws",
    "134.4": "A clown on a small stage finishes a joke with arms wide open while the whole audience of animals sits completely silent with bored blank faces",
    "136.2": "Two friends at a table look at a small model treehouse: one beams proudly while the other raises one finger and argues the opposite with a playful thoughtful smile",
    "136.3": "A big puffed-up walrus wearing a crown shoves its huge body onto a bench, pushing three small penguins off the end and looking very self-important",
    "141.3": "A gentleman sits perfectly upright with a completely calm face, sipping tea, while heavy rain pours on him and the wind blows his picnic things away",
    "156.4": "A curious ladybird looks closely at one single tall green blade of grass with a fine pointed tip and a bright drop of dew on it",
    "158.4": "A kind old woman feeding little birds is suddenly splashed with mud by a passing cart, while two neighbours watch with very sympathetic faces",
    "161.6": "A man opens his front door and groans as the same cheeky raccoon he sent away before stands there again, waving happily and holding a little suitcase",
    # vẽ hỏng
    "97.2": "A young traveller with a backpack stands where a dirt path splits into two separate paths, one leading to sunny hills and one into a dark forest, looking from one to the other",
    "156.5": "A child sits at a table running one finger down the open page of a very thick old directory book, searching carefully, the pages showing only faint grey lines",
}


def main():
    seen = json.load(open(sys.argv[1], encoding="utf-8"))
    lessons = {l["n"]: l for l in json.load(open(os.path.join(HERE, "syllabus.json"), encoding="utf-8"))["lessons"]}
    out = []
    for code, scene in SCENES.items():
        n, k = map(int, code.split("."))
        idiom = lessons[n]["idioms"][k - 1]
        assert idiom["i"].lower() == seen[code]["name"].lower(), (code, idiom["i"], seen[code]["name"])
        out.append(dict(id="vl-" + code.replace(".", "-"), code=code, i=idiom["i"], m=idiom["m"], examples=[], scene=scene, old=seen[code]["url"]))
    json.dump(out, open(os.path.join(HERE, "ve-lai-38.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(len(out), "tranh")


if __name__ == "__main__":
    main()
