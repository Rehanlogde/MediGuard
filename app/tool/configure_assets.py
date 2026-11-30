"""Reproducible original reminder tone and iOS project resource wiring."""
from pathlib import Path
import math
import struct
import wave

root = Path(__file__).resolve().parent.parent
for relative in ['android/app/src/main/res/raw/mediguard_beep.wav', 'ios/Runner/mediguard_beep.wav']:
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), 'wb') as output:
        output.setparams((1, 2, 22050, 0, 'NONE', 'not compressed'))
        frames = bytearray()
        for sample in range(22050 * 2):
            t = sample / 22050
            phase = t % .5
            envelope = min(1, phase / .02, max(0, (.32 - phase) / .03)) if phase < .32 else 0
            frames.extend(struct.pack('<h', int(14000 * envelope * math.sin(2 * math.pi * 880 * t))))
        output.writeframes(frames)

project = root / 'ios/Runner.xcodeproj/project.pbxproj'
data = project.read_text()
if 'AABBCC001122334455667701' not in data:
    data = data.replace('/* Begin PBXBuildFile section */', '/* Begin PBXBuildFile section */\n\t\tAABBCC001122334455667701 /* mediguard_beep.wav in Resources */ = {isa = PBXBuildFile; fileRef = AABBCC001122334455667702; };')
    data = data.replace('/* Begin PBXFileReference section */', '/* Begin PBXFileReference section */\n\t\tAABBCC001122334455667702 /* mediguard_beep.wav */ = {isa = PBXFileReference; lastKnownFileType = audio.wav; path = mediguard_beep.wav; sourceTree = "<group>"; };')
    data = data.replace('97C147021CF9000F007C117D /* Info.plist */,', '97C147021CF9000F007C117D /* Info.plist */,\n\t\t\t\tAABBCC001122334455667702 /* mediguard_beep.wav */,')
    data = data.replace('97C147011CF9000F007C117D /* LaunchScreen.storyboard in Resources */,', '97C147011CF9000F007C117D /* LaunchScreen.storyboard in Resources */,\n\t\t\t\tAABBCC001122334455667701 /* mediguard_beep.wav in Resources */,')
    data = data.replace('INFOPLIST_FILE = Runner/Info.plist;', 'INFOPLIST_FILE = Runner/Info.plist;\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = Runner/Runner.entitlements;')
    project.write_text(data)

plist = root / 'ios/Runner/Info.plist'
plist.write_text(plist.read_text().replace('<string>App</string>', '<string>MediGuard</string>'))
print('Generated 2-second PCM beep, wired iOS resource and keychain entitlements.')
