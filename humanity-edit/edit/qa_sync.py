"""every cut must land on the music: half-beat grid everywhere, and on a syncopated bass hit inside the two drops"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from timeline import *
bad=[]; off=[]
for x in SH:
    if x.f0%HB: bad.append((x.f0,x.src))
    d=section(x.f0)
    if d is not None and ((x.f0-DROPS[d][0]*BEAT)//HB)%32 not in HITS: off.append((round(x.f0/BEAT,1),x.src,x.ev['title']))
print('shots',len(SH),'events',len(EV),'total',SH[-1].f1,'| off-grid:',bad,'| in-drop cuts not on a hit:',off)
for e in EV:
    d=section(e['f0'])
    if d is not None and ((e['f0']-DROPS[d][0]*BEAT)//HB)%32 not in HITS: print('  event off hit',e['f0']/BEAT,e['title'])
n=sum(1 for x in SH if x.f0%BEAT==0); print('cuts on the beat',n,'on the half-beat',len(SH)-n)
