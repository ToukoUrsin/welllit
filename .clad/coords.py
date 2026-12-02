import json,sys
x1=json.load(open(sys.argv[1]))
K=0.5449; W,H=2713,1688
def panel(f): return [round((0.5+(f[0]-0.5)*K)*W), round(f[1]*H)]
out={"A1":panel(x1["A1"]),"H12":panel(x1["H12"]),"rest":panel(x1["rest"]),
     "drop":{k:panel(v) for k,v in x1["drop"].items()},"regrab":{k:panel(v) for k,v in x1["regrab"].items()},
     "done":panel(x1["done"]),"undo":panel(x1["undo"])}
print(json.dumps(out))
