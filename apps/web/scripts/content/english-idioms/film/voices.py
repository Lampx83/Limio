"""Giọng của dàn nhân vật (dùng cho đề clip LTX) và khuôn một cảnh phim."""

GRANDPA = "a warm elderly British man, gentle gravelly voice"
ROSIE = "a cheerful little British girl, bright clear voice"
CLAIRE = "a brisk friendly British woman in her thirties"
BEN = "a hearty good-natured British man around forty"
LEO = "an eager young British man, quick slightly nervous voice"
NINA = "a careful slightly anxious British woman"
HARPER = "a calm authoritative older British woman"
JUNE = "a sweet elderly British grandmother, soft warm voice"
IVY = "a confident British girl of eleven, crisp clear voice"
DALTON = "a gentle British man in his forties, soft deep voice"
GRACE = "a firm friendly British policewoman, steady voice"
MAYA = "a confident young British woman, lively voice"
MARCUS = "a laid-back low-voiced British man"
OSCAR = "a lively nine-year-old British boy, quick excited voice"
PENNINGTON = "a shrill gossipy older British woman"
DANI = "a loud encouraging British woman, clipped sporty voice"
AMARA = "a calm kind British woman doctor"
JOE = "a slow rumbling rural British man"
JASPER = "a dry bored British teenage boy"
TILLY = "a bold energetic eight-year-old British girl"


def S(who, ref, img, before, voice, en, vi, after):
    return dict(who=who, ref=ref, img=img, before=before, voice=voice, en=en, vi=vi, after=after, sec=8)
