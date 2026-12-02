import json
p=json.load(open("panel_coords.json"))
OX,OY=1123,295
d=lambda v:[v[0]+OX,v[1]+OY]
out={"A1":d(p["A1"]),"H12":d(p["H12"]),"rest":d(p["rest"]),
 "drop":{k:d(v) for k,v in p["drop"].items()},
 "regrab":{k:d(v) for k,v in p["regrab"] if False} if False else {k:d(v) for k,v in p["regrab"].items()},
 "done":d(p["done"]),"undo":d(p["undo"]),
 "panel":p,
 "panelOrigin":[OX,OY],
 "how":("Desktop = panel + panelOrigin. 'panel' values are physical pixels inside Preview 1's render area (2713x1688, the same "
        "image as the panel screenshot): computed by the Lens camera itself (LEAF helper x1-recording-coords, start view, default "
        "plate pose yaw 8 deg / 2 cm nearer), converted from the SPECS display area to the panel (x = 0.5 + (x-0.5)*0.5449), and "
        "checked two ways: (1) the same points driven through Interaction Kit's real MouseInteractor fit the plate, grab the pipette "
        "at rest, drop on A1 and A2 (counted) and C3 (wrong well), regrab after each, hover B1/D7 (aim outline on each), click Undo "
        "and Done -- all OK; (2) red markers drawn at these pixels on real panel screenshots sit on A1, H12, the resting pipette, the "
        "drop wells, the standing pipette and the Done/Undo buttons. NOT checked: panelOrigin. I cannot see the desktop from here "
        "(no screen capture or window list) and Lens Studio does not report the panel's screen position; [1123,295] is an estimate "
        "from the saved dock layout (250% scaling, maximized window): x about +-10 px, y about +-50 px (a well row is ~20 px). "
        "To fix it: put the mouse on the top-left corner of the preview render (or send me one full-screen screenshot) and replace "
        "panelOrigin; every other value shifts by the same amount. 'drop' = pointer position for the tip to end over that well "
        "(tip slides under the pointer 0.2 cm above the plate); 'regrab' = a point on the pipette body after it was released "
        "over that well (A3 included). Drags in the check moved the pointer in 6 even steps.")}
json.dump(out,open("C:/hk/coords.json","w"),indent=1)
print(json.dumps({k:out[k] for k in ["A1","H12","rest","done","undo"]}), json.dumps(out["drop"]), json.dumps(out["regrab"]))
