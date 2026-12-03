"""Tranh nền 3D dùng chung cho các khuôn video giới thiệu bài (gioithieu.js). Khoá việc của worker.py: "set_<tên>-<hạt giống>".
Tải về templates/canh/<tên>.jpg sau khi chọn; ô phòng, ô cửa trong khuôn đo theo đúng tranh đã chọn."""
LOOK = ("high-end 3d animated family feature film still, intricate craftsmanship, delicate refined details, richly textured materials, "
        "soft cinematic lighting, crisp sharp detail")
NEG = "people, characters, animals, blurry, soft focus, tilted camera, perspective angle, side view, flat simple shapes, clip art"
SETS = {
    "nha": ("An exquisite, richly detailed English storybook cottage shown as a doll's house, seen exactly straight on from the front and perfectly "
            "symmetrical. The front wall is open to reveal exactly four large rooms of identical size in a strict two by two grid, two upstairs and "
            "two downstairs, divided by thick straight carved oak beams with fine joinery. Each room is plain and empty with soft warm lamp light. "
            "A steep roof of hundreds of small scalloped terracotta tiles touched with moss, ornate carved bargeboards, a round stained glass attic "
            "window, two brick chimneys with gentle smoke, climbing roses and ivy on the side walls, hanging brass lanterns, window boxes full of "
            "flowers, a stone foundation, a cobblestone path, a white picket fence, hydrangea bushes, tiny fireflies, a dreamy golden hour sky with "
            "painted clouds and distant rolling hills. The whole house is visible and fills most of the picture."),
    "cua": ("An elegant storybook hallway wall seen exactly straight on and perfectly symmetrical, with exactly four tall closed arched wooden doors "
            "of identical size evenly spaced in one row, the whole of every door visible. Each door has its own rich colour: cherry red, deep teal, "
            "honey mustard and plum purple, with finely carved raised panels, an ornate brass knob, wrought iron hinges and a small stained glass fan "
            "light, framed by carved cream stone arches. Glowing brass wall lanterns between the doors, trailing ivy and tiny fairy lights above, "
            "deep blue green wallpaper with a subtle golden pattern, polished herringbone wooden floor and an embroidered runner rug."),
}
