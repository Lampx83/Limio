"""Giọng của dàn nhân vật (dùng cho đề clip LTX) và khuôn một cảnh phim."""

GRANDPA = "a warm elderly American man, gentle gravelly voice"
ROSIE = "a cheerful little American girl, bright clear voice"
CLAIRE = "a brisk friendly American woman in her thirties"
BEN = "a hearty good-natured American man around forty"
LEO = "an eager young American man, quick slightly nervous voice"
NINA = "a careful slightly anxious American woman"
HARPER = "a calm authoritative older American woman"
JUNE = "a sweet elderly American grandmother, soft warm voice"
IVY = "a confident American girl of eleven, crisp clear voice"
DALTON = "a gentle American man in his forties, soft deep voice"
GRACE = "a firm friendly American policewoman, steady voice"
MAYA = "a confident young American woman, lively voice"
MARCUS = "a laid-back low-voiced American man"
OSCAR = "a lively nine-year-old American boy, quick excited voice"
PENNINGTON = "a shrill gossipy older American woman"
DANI = "a loud encouraging American woman, clipped sporty voice"
AMARA = "a calm kind American woman doctor"
JOE = "a slow rumbling rural American man"
JASPER = "a dry bored American teenage boy"
TILLY = "a bold energetic eight-year-old American girl"


def S(who, ref, img, before, voice, en, vi, after):
    return dict(who=who, ref=ref, img=img, before=before, voice=voice, en=en, vi=vi, after=after, sec=10)      # thầy 10/12/2026: 8 giây hơi ngắn; clip đã làm giữ nguyên 8 giây
