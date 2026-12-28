"""THE EDIT. Change this file to re-cut the film: 1 beat = 12 frames = 0.4 s. S(source, half-beats, from(cx,cy,zoom), to(cx,cy,zoom), ...)."""
from engine import *
S=Shot
# ---- evidence tags: what the viewer is actually looking at -------------------------------------------------
def tags(**k):
    for a,b in k.items(): A.setdefault(a,{})['tag']=b
R3='3D RECONSTRUCTION'
tags(cell='3D ILLUSTRATION · PROKARYOTE',eifuku='PHOTO · HYDROTHERMAL VENT, NOAA',prochloro='MICROGRAPH · LIVING CYANOBACTERIUM',anomalo='FOSSIL · ANOMALOCARIS, SMITHSONIAN',anomeye='FOSSIL · ANOMALOCARIS EYE, UNE PHOTOS',tiktaalik='ILLUSTRATION · TIKTAALIK, Z. DERETSKY / NSF',trike='3D SCAN · TRICERATOPS, SMITHSONIAN',asteroid='3D RECONSTRUCTION · ASTEROID MODEL, NASA',impact='ILLUSTRATION · DON DAVIS / NASA, 1994',lucyw='PHOTO · CAST OF LUCY, MNHN PARIS, BY “120”',fire=R3,sapiens=R3,sapiens2=R3,mammoth='3D SCAN · WOOLLY MAMMOTH, SMITHSONIAN',chauvet='PHOTO · REPLICA OF CHAUVET CAVE',chauvet2='PHOTO · REPLICA OF CHAUVET CAVE',
 sennedjem='TOMB PAINTING · EGYPT, c. 1200 BCE',cuneiform='CLAY TABLET · c. 3100-2900 BCE, THE MET',haulers=R3,kheops='PHOTO · GREAT PYRAMID TODAY, BY NINA',stonehenge='PHOTO · GARETH WISCOMBE',hammurabi='PHOTO · STELE IN THE LOUVRE, J. MANUEL',hammurabi2='PHOTO · STELE IN THE LOUVRE, JOHN ROSS',guang='3D SCAN · RITUAL EWER, SMITHSONIAN',buddha='3D SCAN · 6TH-CENTURY STATUE, SMITHSONIAN',gandhara='PHOTO · GANDHARA BUDDHA, TOKYO NATIONAL MUSEUM',phalanx=R3,leonidas='PAINTING · J.-L. DAVID, 1814',parthenon='PHOTO · PARTHENON TODAY',
 issus='ROMAN MOSAIC · c. 100 BCE, NAPLES',terracotta='PHOTO · TERRACOTTA ARMY, J.-M. HULLOT',hannibal='PAINTING · J. M. W. TURNER, 1812',caesar='PAINTING · V. CAMUCCINI, 1804-05',jesusw='PAINTING · D. VELÁZQUEZ, c. 1632',pollice='PAINTING · J.-L. GÉRÔME, 1872',sackc='PAINTING · J.-N. SYLVESTRE, 1890',quran="MANUSCRIPT · BLUE QUR'AN",vikings='PAINTING · C. KROHG, 1893',bayeux='BAYEUX TAPESTRY · 1070s',jerusalem='PAINTING · É. SIGNOL, 1847',genghis='ALBUM PORTRAIT · YUAN DYNASTY',beijing='MINIATURE · 1430, MONGOL SIEGE',musa='CATALAN ATLAS · 1375',
 death='PAINTING · P. BRUEGEL, c. 1562',mehmed='PAINTING · J.-J. BENJAMIN-CONSTANT, 1876',gutenberg='GUTENBERG BIBLE · c. 1455',columbus='PAINTING · J. VANDERLYN, 1847',adam2='FRESCO · MICHELANGELO, c. 1511',tenoch='PAINTING · 17TH CENTURY',globe='3D GLOBE · ROUTE APPROXIMATE',sekigahara='FOLDING SCREEN · 1854',newton='PAINTING · G. KNELLER, 1689',washington='3D SCAN · GREENOUGH STATUE, SMITHSONIAN',delaware='PAINTING · E. LEUTZE, 1851',bastille='PAINTING · J.-P. HOUËL, 1789',jenner3='PAINTING · E. BOARD, c. 1910',raffet='ENGRAVING AFTER A. RAFFET, 1839',waterloo='PAINTING · E. THOMPSON, 1881',rail3='PRINT · LIVERPOOL & MANCHESTER RAILWAY, 1831',telegraph='3D SCAN · MORSE-VAIL KEY, SMITHSONIAN',lincoln='3D SCAN · 1865 LIFE MASK, SMITHSONIAN',bulb='3D RECONSTRUCTION · EDISON LAMP, 1879',flight='PHOTO · J. T. DANIELS, 17 DEC 1903',flyer='3D RECONSTRUCTION · AIRCRAFT SCAN, SMITHSONIAN',
 trench=R3,trenchp='PHOTO · J. W. BROOKE, 1916',mark1=R3,gasmask='PHOTO · F. HURLEY, 1917',dogfight=R3,vickers='PHOTO · J. W. BROOKE, 1916',chateau='PHOTO · F. HURLEY, 1917',gassed='PHOTO · T. K. AITKEN, 1918',tankphoto='PHOTO · E. BROOKS, 1916',petrograd='PHOTO · V. BULLA, 1917',flu='PHOTO · CAMP FUNSTON, KANSAS, 1918',suffrage4='PHOTO · NEW YORK, 1912',fleming='PHOTO · ALEXANDER FLEMING, 1943',crash2='PHOTO · ASSOCIATED PRESS, 24 OCT 1929',empire='PHOTO · LEWIS HINE, 1930',migrant='PHOTO · DOROTHEA LANGE, 1936',hindenburg='PHOTO · SAM SHERE, 1937',warsaw='PHOTO · JULIEN BRYAN, WARSAW 1939',britain=R3,zeros=R3,arizona='PHOTO · USS ARIZONA, U.S. NAVY',t34=R3,jaws='PHOTO · R. F. SARGENT, 6 JUNE 1944',iwojima='PHOTO · JOE ROSENTHAL, 23 FEB 1945',
 trin1='PHOTO · 0.025 SECONDS, LOS ALAMOS',trin2='PHOTO · 2 SECONDS, LOS ALAMOS',trin3='PHOTO · 4 SECONDS, LOS ALAMOS',trin4='PHOTO · 9 SECONDS, LOS ALAMOS',b29=R3,hiroshima='PHOTO · G. R. CARON, 6 AUG 1945',hr1='PHOTO · HIROSHIMA, 17 NOV 1945',nehru2='PHOTO · NEHRU, “TRYST WITH DESTINY” SPEECH',x1='3D RECONSTRUCTION · AIRCRAFT SCAN, SMITHSONIAN',korea='PHOTO · R. V. SPENCER, 1951',dna='3D MODEL · B-DNA',everest='3D TERRAIN · SATELLITE ELEVATION DATA',summit=R3,sputnik='3D MODEL · BUILT TO SCALE',gagarin='PHOTO · ARTO JOUSI, 1961',u2cuba='PHOTO · U-2 SPY PLANE, 14 OCT 1962',mlk='PHOTO · R. SCHERMAN, 28 AUG 1963',mlkcrowd2='PHOTO · U.S. NATIONAL ARCHIVES, 28 AUG 1963',hueys=R3,vietnam='PHOTO · J. K. F. DUNG, 1966',saturn='3D MODEL · NASA',a11launch='PHOTO · NASA, 16 JULY 1969',eagle='3D RECONSTRUCTION · MODEL, NASA',aldrin='PHOTO · NEIL ARMSTRONG / NASA',buzzflag='PHOTO · NEIL ARMSTRONG / NASA',columbia='3D SCAN · COLUMBIA, SMITHSONIAN',smallpox='PHOTO · CDC, 1980',berlin='PHOTO · SUE REAM, NOV 1989',discovery='3D SCAN · DISCOVERY, SMITHSONIAN',timbl='PHOTO · TIM BERNERS-LEE, S. TANAKA',mandela='PHOTO · LSE LIBRARY, 6 APRIL 2000',surrender='PHOTO · S. E. KORPANTY, U.S. ARMY',kadesh='PAINTING · K. ODERICH, 1907',mandela_b='PHOTO · LSE LIBRARY, 6 APRIL 2000',
 iss='3D MODEL · NASA',groundzero='PHOTO · U.S. NAVY, 17 SEPT 2001',iraq='PHOTO · BAGHDAD, 13 NOV 2003',jobs='PHOTO · B. PATTERSON, 9 JAN 2007',f9land='PHOTO · SPACEX, 21 DEC 2015',blackhole='EVENT HORIZON TELESCOPE · CC BY 4.0',covid='ILLUSTRATION · CDC',ingenuity='3D RECONSTRUCTION · MODEL, NASA',ua2='PHOTO · PAKKIN LEUNG, REFUGEES IN POLAND, MARCH 2022',webb='3D MODEL · NASA',mind='3D ILLUSTRATION · PREDICTING THE NEXT WORD',deepfield='IMAGE · NASA / ESA / CSA / STScI',wars='EVERY WAR IN THIS FILM',art_pad='PHOTO · NASA, 1 APRIL 2026',crowd='3D · COLOURED FROM THE ARTEMIS II EARTH PHOTO',art_sep='PHOTO · CORE STAGE SEPARATION, NASA')
for k in('art_ign','art_ign2','art_wide','art_lift1','art_lift2','art_lift3','art_lift4','art_ir'): A[k]=dict(tag='PHOTO · NASA, 1 APRIL 2026')
A.update({'media/nasa/art002e013361.jpg':dict(tag='PHOTO · WISEMAN, GLOVER, KOCH, HANSEN'),'media/nasa/art002e009288.jpg':dict(tag='PHOTO · EARTHSET, ARTEMIS II CREW'),'media/nasa/art002e021110.jpg':dict(tag='PHOTO · ARTEMIS II CREW, 6 APRIL 2026'),'media/nasa/art002e009276.jpg':dict(tag='PHOTO · ARTEMIS II CREW'),'coresep':dict(tag='VIDEO · ORION CAMERA, NASA')})
I=lambda k:'img:'+k; Q=lambda k:'seq:'+k
OLD=dict(sat=.92,con=1.14,split='warm'); OIL=dict(sat=1.05,con=1.12,split='warm'); BW=dict(sat=0,con=1.10,split='sepia',gam=1.05,bri=.93,bloom=.5); COLD=dict(sat=.85,con=1.15,split='cold'); WAR=dict(sat=.82,con=1.20,split='blood',emb=.55); D3=dict(sat=1.08,con=1.20,bri=1.04); D3W=dict(sat=.92,con=1.26,split='blood',emb=.45); NAT=dict(sat=1.08,con=1.10); SP=dict(sat=1.05,con=1.16)
N=lambda d,**k:{**d,**k}
# ================= beats 0-31 · LIFE =================
event(6,'AT LEAST 3.5 BILLION YEARS AGO','LIFE BEGINS',[S(Q('cell'),8,(.5,.5,1.0),(.5,.5,1.0),ez='lin',g=N(D3,bloom=1.6,punch=0),fx='soft'),S(I('eifuku'),4,(.42,.55,1.05),(.56,.42,1.30),g=N(COLD,dust=.6))],kind='life',era='deep')
event(3,'~2.4 BILLION YEARS AGO','OXYGEN FILLS THE AIR',[S(I('prochloro'),3,(.50,.50,1.05),(.52,.48,1.22),rot=(-3,2),g=dict(sat=1.1,con=1.18,split='deep',dust=.5)),S(I('prochloro'),3,(.62,.40,1.9),(.42,.56,2.1),rot=(4,-3),g=dict(sat=1.1,con=1.25,split='deep',dust=.5))],kind='life',era='deep')
event(4,'~539 MILLION YEARS AGO','CAMBRIAN EXPLOSION',[S(I('anomalo'),4,(.40,.42,1.08),(.58,.62,1.32),rot=(0,-4),g=N(NAT,con=1.2)),S(I('anomeye'),4,(.70,.42,1.55),(.36,.46,1.25),g=N(NAT,con=1.15))],kind='life',era='deep')
event(3,'~375 MILLION YEARS AGO','FINS BECOME LIMBS',[S(I('tiktaalik'),6,(.62,.52,1.05),(.40,.50,1.42),g=N(NAT,sat=1.0),fx='whipL')],kind='life',era='deep')
event(4,'230–66 MILLION YEARS AGO','AGE OF DINOSAURS',[S(Q('trike'),8,ez='lin',g=N(D3,dust=.7,con=1.24))],kind='life',era='deep')
event(5,'66 MILLION YEARS AGO','ASTEROID IMPACT',[S(Q('asteroid'),4,ez='lin',g=N(D3,bri=1.12)),S(I('impact'),6,(.50,.46,1.02),(.50,.40,1.45),ez='in_',g=N(SP,emb=1.0,flash=.55,shk=.55))],sub='ABOUT 75% OF SPECIES VANISH',kind='loss',era='deep')
event(3,'3.2 MILLION YEARS AGO','LUCY WALKS UPRIGHT',[S(I('lucyw'),6,(.80,.27,2.1),(.5,.5,1.0),ez='io',g=N(NAT,con=1.15))],kind='life',era='deep')
event(4,'~400,000 YEARS AGO','HUMANS MAKE FIRE',[S(Q('fire'),8,ez='lin',g=N(D3,emb=.5,bloom=1.5,bri=1.15))],kind='feat',era='deep')
# ================= 32-63 · HUMANITY =================
event(4,'~300,000 YEARS AGO','HOMO SAPIENS',[S(Q('sapiens'),4,ez='lin',g=N(D3,flash=.35,bloom=1.4)),S(Q('sapiens2'),4,ez='lin',g=N(D3,con=1.26,bloom=1.2,dust=.4))],era='deep')
event(3,'~36,000 YEARS AGO','CHAUVET CAVE ART',[S(Q('mammoth'),2,start=3,ez='lin',g=N(D3,bri=.64,bloom=.4)),S(I('chauvet'),2,(.56,.45,1.12),(.48,.48,1.24),g=OLD),S(I('chauvet2'),2,(.45,.60,1.35),(.55,.40,1.20),g=OLD)],era='deep')
event(2,'~11,000 YEARS AGO','FARMING BEGINS',[S(I('sennedjem'),4,(.40,.56,1.12),(.54,.50,1.30),g=N(OLD,sat=.78))],era='deep')
event(2,'c. 3200 BCE','WRITING',[S(I('cuneiform'),4,(.42,.40,1.35),(.56,.56,1.75),rot=(-3,3),g=N(OLD,con=1.25))],era='antiq')
event(4,'c. 2560 BCE','GREAT PYRAMID OF GIZA',[S(Q('haulers'),4,ez='lin',g=N(D3,con=1.26)),S(I('kheops'),4,(.42,.60,1.02),(.55,.46,1.28),g=N(NAT,con=1.12,split='warm',bri=.92))],era='antiq')
event(2,'c. 2500 BCE','STONEHENGE',[S(I('stonehenge'),4,(.40,.55,1.05),(.58,.50,1.28),g=N(COLD,con=1.22))],era='antiq')
event(2,'c. 1750 BCE','CODE OF HAMMURABI',[S(I('hammurabi'),2,(.60,.32,1.15),(.58,.30,1.45),g=N(OLD,con=1.2)),S(I('hammurabi2'),2,(.42,.45,1.25),(.50,.50,1.45),g=N(OLD,con=1.25))],era='antiq')
event(3,'c. 1274 BCE','BATTLE OF KADESH',[S(I('kadesh'),4,(.42,.55,1.04),(.60,.42,1.28),g=N(WAR,sat=1.0)),S(I('kadesh'),2,(.66,.26,2.0),(.63,.30,2.3),g=N(WAR,sat=1.0))],kind='war',era='antiq')
event(2,'c. 1100 BCE','SHANG DYNASTY BRONZE',[S(Q('guang'),4,ez='lin',g=N(D3,bri=1.15))],era='antiq')
event(2,'c. 500 BCE','THE BUDDHA TEACHES',[S(Q('buddha'),2,ez='lin',start=3,g=N(D3,bri=1.12)),S(I('gandhara'),2,(.5,.20,1.0),(.5,.165,1.12),g=N(OLD,con=1.12))],era='antiq')
event(4,'480 BCE','THERMOPYLAE',[S(Q('phalanx'),6,ez='lin',g=N(D3W,con=1.28,dust=.4),fx='whipL'),S(I('leonidas'),2,(.50,.42,1.35),(.51,.38,1.6),g=N(OIL,emb=.4))],kind='war',era='antiq')
event(2,'447–432 BCE','PARTHENON',[S(I('parthenon'),4,(.56,.58,1.16),(.64,.46,1.36),g=N(NAT,con=1.12))],era='antiq')
# ================= 64-95 · EMPIRES =================
event(3,'333 BCE','ALEXANDER AT ISSUS',[S(I('issus'),2,(.52,.50,1.02),(.50,.50,1.10),g=N(WAR,sat=1.0)),S(I('issus'),2,(.17,.40,2.5),(.19,.41,2.8),g=N(WAR,sat=1.0)),S(I('issus'),2,(.61,.27,2.5),(.59,.29,2.8),g=N(WAR,sat=1.0))],kind='war',era='antiq')
event(3,'221 BCE','CHINA UNIFIED',[S(I('terracotta'),3,(.50,.40,1.03),(.50,.52,1.20),g=N(COLD,con=1.22)),S(I('terracotta'),3,(.44,.80,1.9),(.54,.78,2.2),g=N(COLD,con=1.22))],era='antiq')
event(2,'218 BCE','HANNIBAL CROSSES THE ALPS',[S(I('hannibal'),4,(.50,.50,1.0),(.58,.68,1.32),g=N(WAR,sat=1.0,bri=1.0))],kind='war',era='antiq')
event(3,'44 BCE','CAESAR ASSASSINATED',[S(I('caesar'),4,(.60,.50,1.04),(.45,.52,1.25),g=OIL),S(I('caesar'),2,(.40,.50,2.3),(.42,.47,2.6),g=OIL)],kind='loss',era='antiq')
event(2,'c. 30 CE','CRUCIFIXION OF JESUS',[S(I('jesusw'),4,(.5,.5,1.0),(.56,.36,1.30),g=N(OIL,con=1.15))],era='antiq')
event(3,'80 CE','COLOSSEUM OPENS',[S(I('pollice'),3,(.40,.55,1.02),(.55,.52,1.22),g=OIL),S(I('pollice'),3,(.47,.50,2.0),(.44,.47,2.35),g=OIL)],era='antiq')
event(2,'410 CE','ROME IS SACKED',[S(I('sackc'),2,(.5,.78,1.0),(.5,.75,1.06),g=N(OIL,emb=.7)),S(I('sackc'),2,(.5,.22,1.0),(.5,.185,1.10),g=N(OIL,emb=.7))],kind='war',era='antiq')
event(2,'622 CE',"THE HIJRA · ISLAM'S YEAR ONE",[S(I('quran'),4,(.40,.45,1.25),(.60,.55,1.45),g=N(NAT,con=1.15))],era='antiq')
event(2,'1021','VIKINGS IN NORTH AMERICA',[S(I('vikings'),4,(.36,.55,1.04),(.58,.42,1.35),g=N(OIL,split='cold'))],era='medi')
event(2,'1066','BATTLE OF HASTINGS',[S(I('bayeux'),4,(.42,.52,1.05),(.56,.50,1.32),g=N(OLD,con=1.05,bri=.86))],kind='war',era='medi')
event(2,'1099','CRUSADERS TAKE JERUSALEM',[S(I('jerusalem'),4,(.50,.56,1.03),(.52,.46,1.36),g=N(OIL,emb=.5,bri=.9))],kind='war',era='medi')
event(4,'1206','GENGHIS KHAN',[S(I('genghis'),4,(.5,.50,1.0),(.52,.425,1.15),g=N(OLD,con=1.12)),S(I('beijing'),4,(.45,.60,1.05),(.55,.40,1.35),g=N(WAR,sat=1.0))],sub='THE MONGOL EMPIRE IS FOUNDED',kind='war',era='medi')
event(2,'1324',"MANSA MUSA'S PILGRIMAGE",[S(I('musa'),4,(.50,.46,1.08),(.47,.31,1.72),g=N(OLD,sat=1.15))],era='medi')
# ================= 96-127 · WORLDS COLLIDE =================
event(2,'1347–1351','THE BLACK DEATH',[S(I('death'),4,(.34,.60,1.30),(.62,.46,1.45),g=N(OIL,sat=.85,emb=.6))],kind='loss',era='medi')
event(2,'1453','CONSTANTINOPLE FALLS',[S(I('mehmed'),2,(.5,.44,1.0),(.5,.38,1.12),g=N(OIL,emb=.6)),S(I('mehmed'),2,(.52,.31,1.75),(.50,.36,2.1),g=N(OIL,emb=.6))],kind='war',era='medi')
event(2,'c. 1455','GUTENBERG PRINTS THE BIBLE',[S(I('gutenberg'),4,(.42,.20,1.35),(.58,.50,1.60),g=N(OLD,con=1.05,bri=.88,sat=.7))],era='press')
event(2,'1492','COLUMBUS REACHES THE AMERICAS',[S(I('columbus'),4,(.62,.50,1.04),(.48,.55,1.42),g=OIL)],era='press')
event(2,'1512','SISTINE CHAPEL CEILING',[S(I('adam2'),2,(.49,.49,1.22),(.48,.48,1.40),g=N(OIL,bri=.95)),S(I('adam2'),2,(.390,.480,3.0),(.390,.480,3.6),g=N(OIL,bri=.93))],era='press')
event(2,'1521','TENOCHTITLAN FALLS',[S(I('tenoch'),4,(.38,.55,1.10),(.62,.45,1.40),g=N(WAR,sat=1.0))],kind='war',era='press')
event(2,'1522','FIRST VOYAGE AROUND THE WORLD',[S(Q('globe'),4,ez='lin',g=N(D3,bri=1.1))],era='press')
event(2,'1600','BATTLE OF SEKIGAHARA',[S(I('sekigahara'),4,(.42,.52,1.05),(.56,.48,1.45),g=N(WAR,sat=1.1))],kind='war',era='press')
event(1,'1687',"NEWTON'S LAW OF GRAVITY",[S(I('newton'),2,(.5,.34,1.10),(.5,.30,1.28),g=OIL)],era='press')
event(2,'1776','AMERICAN INDEPENDENCE',[S(I('delaware'),2,(.60,.55,1.05),(.52,.48,1.32),g=OIL),S(Q('washington'),2,ez='lin',g=N(D3,bri=.92,bloom=.6))],era='press')
event(1,'1789','FRENCH REVOLUTION',[S(I('bastille'),2,(.50,.60,1.10),(.52,.46,1.35),g=N(WAR,sat=1.0))],kind='war',era='press')
event(1,'1796','FIRST VACCINE',[S(I('jenner3'),2,(.46,.44,1.05),(.47,.40,1.36),g=OIL)],era='press')
event(1,'1804','HAITI WINS ITS FREEDOM',[S(I('raffet'),2,(.42,.47,1.05),(.52,.42,1.28),g=N(OIL,emb=.5))],era='press')
event(2,'1815','WATERLOO',[S(I('waterloo'),2,(.50,.50,1.02),(.50,.50,1.18),ez='in_',g=N(OIL,emb=.5,shk=.35)),S(I('waterloo'),2,(.56,.42,2.0),(.55,.44,2.5),ez='in_',g=N(OIL,emb=.5,shk=.35))],kind='war',era='indus')
event(1,'1830','INTERCITY RAILWAYS',[S(I('rail3'),2,(.27,.20,1.75),(.33,.20,1.62),ez='lin',g=N(NAT,con=1.12))],era='indus')
event(1,'1844','THE TELEGRAPH',[S(Q('telegraph'),2,ez='lin',g=N(D3,bri=1.25))],era='indus')
event(2,'1865','U.S. ABOLISHES SLAVERY',[S(Q('lincoln'),4,ez='lin',g=N(D3,bri=.70,bloom=.4))],era='indus')
event(1,'1879',"EDISON'S LIGHT BULB",[S(Q('bulb'),2,ez='lin',g=N(D3,bri=1.15,bloom=1.7,punch=.5))],era='indus')
event(3,'1903','POWERED FLIGHT',[S(I('flight'),2,(.55,.55,1.05),(.52,.52,1.30),g=BW),S(Q('flyer'),4,ez='lin',g=N(D3,con=1.25,cutblack=5))],era='indus')
# ================= 128-159 · DROP 1 (syncopated bass hits) =================
event(9.5,'1914–1918','WORLD WAR I',[S(Q('trench'),3,ez='lin',g=N(D3W,punch=0,emb=.9,bri=.80,bloom=.6),fx='big:1914–18,war,15'),S(I('trenchp'),3,(.40,.55,1.05),(.55,.50,1.25),g=N(BW,bri=1.38,gam=.88,con=1.04)),S(Q('mark1'),4,ez='lin',g=N(D3W,bri=1.12)),S(I('gasmask'),3,(.5,.42,1.05),(.5,.34,1.30),g=BW),S(Q('dogfight'),3,ez='lin',g=N(D3W,emb=0)),S(I('vickers'),3,(.45,.50,1.08),(.55,.48,1.30),g=BW)],kind='war',era='war')
event(6.5,'1914–1918','WORLD WAR I',[S(I('chateau'),3,(.40,.60,1.02),(.55,.46,1.30),g=BW),S(Q('dogfight'),4,start=18,ez='lin',g=N(D3W,emb=0)),S(I('gassed'),4,(.30,.45,1.10),(.62,.45,1.20),ez='lin',g=BW),S(Q('trench'),2,start=12,ez='lin',g=N(D3W,emb=.9))],sub='ABOUT 16 MILLION DEAD',kind='war',era='war')
event(5,'1917','RUSSIAN REVOLUTION',[S(I('petrograd'),3,(.50,.40,1.0),(.52,.38,1.16),g=BW),S(I('petrograd'),3,(.70,.38,1.75),(.62,.36,1.95),g=BW),S(I('petrograd'),4,(.38,.32,1.55),(.48,.46,1.05),g=BW)],kind='war',era='war')
event(6,'1918','INFLUENZA PANDEMIC',[S(I('flu'),3,(.50,.55,1.02),(.50,.50,1.15),g=BW),S(I('flu'),3,(.30,.62,1.9),(.42,.58,1.9),g=BW),S(I('flu'),3,(.72,.45,1.8),(.60,.50,2.0),g=BW),S(I('flu'),3,(.50,.50,1.35),(.50,.48,1.15),g=BW)],sub='AT LEAST 50 MILLION DEAD',kind='loss',era='war')
event(2,'1920','VOTES FOR WOMEN · U.S.',[S(I('suffrage4'),4,(.52,.60,1.02),(.36,.68,1.55),g=BW)],sub='19TH AMENDMENT',era='war')
event(3,'1928','PENICILLIN',[S(I('fleming'),4,(.5,.46,1.0),(.5,.30,1.05),g=N(NAT,con=1.15)),S(I('fleming'),2,(.55,.60,1.45),(.55,.57,1.7),g=N(NAT,con=1.15))],era='war')
# ================= 160-191 =================
event(2,'1929','WALL STREET CRASHES',[S(I('crash2'),4,(.50,.62,1.02),(.55,.55,1.22),g=BW)],kind='loss',era='war')
event(3,'1931','EMPIRE STATE BUILDING',[S(I('empire'),3,(.48,.52,1.05),(.52,.45,1.22),g=BW),S(I('empire'),3,(.58,.40,1.8),(.50,.46,1.6),g=BW)],era='war')
event(2,'1930s','THE GREAT DEPRESSION',[S(I('migrant'),4,(.5,.42,1.0),(.5,.25,1.06),g=BW)],kind='loss',era='war')
event(2,'1937','THE HINDENBURG',[S(I('hindenburg'),4,(.55,.45,1.05),(.42,.42,1.35),g=N(BW,emb=.8,shk=.3))],kind='loss',era='war')
event(4,'1 SEPTEMBER 1939','WORLD WAR II BEGINS',[S(I('warsaw'),4,(.50,.50,1.0),(.52,.56,1.16),g=BW),S(I('warsaw'),4,(.56,.52,1.55),(.565,.505,1.85),g=BW)],kind='war',era='war')
event(5,'1940','BATTLE OF BRITAIN',[S(Q('britain'),10,ez='lin',g=N(D3W,emb=0,con=1.2,sat=1.02,split='neutral',shk=.2))],kind='war',era='war')
event(4,'7 DECEMBER 1941','PEARL HARBOR',[S(Q('zeros'),4,ez='lin',g=N(D3W,emb=0)),S(I('arizona'),4,(.45,.60,1.05),(.55,.42,1.35),g=N(BW,emb=.9,flash=.35,shk=.5))],kind='war',era='war')
event(3,'1942–1943','STALINGRAD',[S(Q('t34'),6,ez='lin',g=N(D3W,split='cold',emb=.3,sat=.8))],kind='war',era='war')
event(5,'6 JUNE 1944','D-DAY',[S(I('jaws'),4,(.50,.55,1.03),(.50,.45,1.22),g=BW),S(I('jaws'),2,(.47,.52,1.7),(.48,.50,1.95),g=BW),S(I('jaws'),4,(.52,.54,1.40),(.50,.47,1.10),g=BW)],kind='war',era='war')
event(2,'23 FEBRUARY 1945','IWO JIMA',[S(I('iwojima'),4,(.50,.60,1.0),(.54,.58,1.16),g=BW,fx='whipU')],kind='war',era='war')
# ================= 192-223 =================
event(4,'16 JULY 1945','THE FIRST ATOMIC BOMB',[S(I('trin1'),2,(.5,.52,1.12),(.5,.52,1.16),g=N(BW,flash=.5)),S(I('trin2'),2,(.5,.50,1.10),(.5,.50,1.16),g=BW),S(I('trin3'),2,(.5,.48,1.10),(.5,.48,1.18),g=BW),S(I('trin4'),2,(.5,.46,1.10),(.5,.44,1.22),g=BW)],kind='loss',era='war')
event(5,'6 AUGUST 1945','HIROSHIMA',[S(Q('b29'),4,ez='lin',g=N(D3,pulse=.4,punch=0),fx='soft'),S(I('hiroshima'),4,(.5,.62,1.0),(.5,.38,1.10),ez='lin',g=N(BW,pulse=.3,punch=0),fx='soft'),S(I('hr1'),2,(.52,.66,1.0),(.56,.68,1.07),ez='lin',g=N(BW,pulse=.3,punch=0),fx='soft')],sub='ABOUT 140,000 DEAD BY THE END OF 1945',kind='loss',era='war')
event(3,'2 SEPTEMBER 1945','WORLD WAR II ENDS',[S(I('surrender'),6,(.46,.55,1.02),(.54,.50,1.20),ez='lin',g=N(BW,pulse=.3,punch=.4),fx='soft')],sub='ABOUT 60 MILLION DEAD',kind='loss',era='war')
event(2,'15 AUGUST 1947','INDIA INDEPENDENT',[S(I('nehru2'),4,(.42,.46,1.12),(.30,.40,1.60),g=BW,box=(.022,.025,.985,.972))],era='space')
event(3,'14 OCTOBER 1947','FASTER THAN SOUND',[S(Q('x1'),6,ez='lin',g=N(D3,shk=.25,bloom=1.4),fx='whipR')],era='space')
event(2,'1950–1953','KOREAN WAR',[S(I('korea'),4,(.54,.50,1.0),(.58,.42,1.20),g=BW)],kind='war',era='space')
event(3,'1953','THE DOUBLE HELIX OF DNA',[S(Q('dna'),6,ez='lin',g=N(D3,bloom=1.2))],era='space')
event(5,'29 MAY 1953','SUMMIT OF EVEREST',[S(Q('everest'),6,ez='lin',g=N(D3,con=1.15)),S(Q('summit'),4,ez='lin',g=N(D3,con=1.15))],era='space')
event(3,'4 OCTOBER 1957','SPUTNIK · FIRST SATELLITE',[S(Q('sputnik'),6,ez='lin',g=D3)],era='space')
event(2,'12 APRIL 1961','FIRST HUMAN IN SPACE',[S(I('gagarin'),4,(.5,.44,1.0),(.5,.335,1.05),g=BW)],era='space')
# ================= 224-255 =================
event(2,'OCTOBER 1962','CUBAN MISSILE CRISIS',[S(I('u2cuba'),4,(.32,.215,1.55),(.5,.42,1.0),g=N(BW,con=1.12))],kind='war',era='space')
event(3,'28 AUGUST 1963','“I HAVE A DREAM”',[S(I('mlk'),3,(.5,.36,1.0),(.53,.25,1.10),g=BW),S(I('mlkcrowd2'),3,(.54,.62,1.12),(.54,.40,1.0),g=BW,box=(.012,.014,.984,.986))],era='space')
event(4,'1955–1975','VIETNAM WAR',[S(Q('hueys'),6,ez='lin',g=N(D3W,sat=1.1,emb=.3,bloom=1.4)),S(I('vietnam'),2,(.45,.50,1.05),(.55,.48,1.22),g=N(NAT,split='warm'))],kind='war',era='space')
event(11,'20 JULY 1969','HUMANS WALK ON THE MOON',[S(I('a11launch'),2,(.5,.70,1.02),(.5,.50,1.12),g=N(NAT,flash=.35,shk=.5)),S(Q('saturn'),4,ez='lin',g=N(D3,shk=.35,bloom=.8,bri=.90,sat=1.18)),S(Q('eagle'),6,ez='lin',g=N(D3,con=1.12,bri=.86,bloom=.6)),S(I('aldrin'),4,(.5,.36,1.0),(.51,.255,1.06),g=N(SP,con=1.12)),S(I('buzzflag'),2,(.45,.55,1.05),(.55,.50,1.20),g=N(SP,con=1.12)),S(Q('columbia'),4,ez='lin',g=N(D3,bri=.95,bloom=.6))],era='space')
event(2,'1980','SMALLPOX ERADICATED',[S(I('smallpox'),4,(.50,.57,1.0),(.50,.55,1.08),g=BW)],era='space')
event(3,'9 NOVEMBER 1989','THE BERLIN WALL FALLS',[S(I('berlin'),3,(.5,.52,1.0),(.5,.42,1.08),g=N(NAT,con=1.15)),S(I('berlin'),3,(.46,.40,1.5),(.52,.38,1.35),g=N(NAT,con=1.15))],era='space')
event(2,'24 APRIL 1990','HUBBLE REACHES SPACE',[S(Q('discovery'),4,ez='lin',g=N(D3,bri=.92,con=1.15,bloom=.6))],era='space')
event(2,'1991','THE WORLD WIDE WEB OPENS',[S(I('timbl'),4,(.45,.45,1.10),(.55,.42,1.35),g=N(NAT,split='cold'),fx='glitch')],era='now')
event(3,'10 MAY 1994','MANDELA BECOMES PRESIDENT',[S(I('mandela_b'),6,(.46,.44,1.0),(.47,.40,1.14),g=BW)],sub='APARTHEID ENDS IN SOUTH AFRICA',era='now')
# ================= 256-287 =================
event(2,'2 NOVEMBER 2000','LIVING IN SPACE',[S(Q('iss'),4,ez='lin',g=N(D3,bri=.90,con=1.14,bloom=.6))],sub='THE ISS HAS BEEN CREWED EVER SINCE',era='now')
event(3,'11 SEPTEMBER 2001','9/11 ATTACKS',[S(I('groundzero'),6,(.5,.66,1.0),(.5,.40,1.10),ez='lin',g=N(NAT,sat=.7,pulse=.3,punch=0),fx='soft')],sub='2,977 PEOPLE KILLED',kind='loss',era='now')
event(2,'2003','IRAQ WAR',[S(I('iraq'),4,(.45,.55,1.05),(.55,.48,1.28),g=N(WAR,sat=.9))],kind='war',era='now')
event(2,'2007','THE FIRST IPHONE',[S(I('jobs'),4,(.50,.44,1.0),(.50,.46,1.09),g=N(NAT,split='cold'))],era='now')
event(2,'21 DECEMBER 2015','FIRST ORBITAL BOOSTER LANDS',[S(I('f9land'),4,(.50,.70,1.05),(.50,.50,1.25),g=N(NAT,bloom=1.6))],era='now')
event(2,'10 APRIL 2019','FIRST IMAGE OF A BLACK HOLE',[S(I('blackhole'),4,(.5,.5,1.0),(.5,.5,1.35),rot=(-6,4),g=N(NAT,bloom=1.4))],era='now')
event(2,'11 MARCH 2020','COVID-19 PANDEMIC',[S(I('covid'),4,(.5,.5,1.34),(.5,.5,1.64),rot=(0,9),ez='lin',g=N(NAT,split='blood'))],kind='loss',era='now')
event(2,'19 APRIL 2021','FLIGHT ON MARS',[S(Q('ingenuity'),4,ez='lin',g=N(D3,dust=.5))],era='now')
event(2,'24 FEBRUARY 2022','RUSSIA INVADES UKRAINE',[S(I('ua2'),4,(.44,.44,1.0),(.40,.36,1.20),g=N(NAT,sat=.80,con=1.12))],kind='war',era='now')
event(2,'12 JULY 2022','WEBB SEES THE DEEP UNIVERSE',[S(Q('webb'),2,start=5,ez='lin',g=N(D3,bri=.95,bloom=.8)),S(I('deepfield'),2,(.45,.48,1.15),(.52,.52,1.55),g=N(SP,bloom=1.4),fx='whipU')],era='now')
event(3,'14 MARCH 2023','CLAUDE IS RELEASED',[S(Q('mind'),6,(.5,.5,1.0),(.5,.5,1.0),ez='lin',g=N(D3,con=1.14,bloom=1.5,punch=.4))],sub='THE AI THAT MADE THIS EDIT',era='now')
event(3,'2025','65 ARMED CONFLICTS',[S('grid:wars',6,(.5,.5,1.35),(.5,.5,1.0),ez='io',g=dict(sat=1,con=1.2,split='blood',emb=.8))],sub='THE MOST SINCE RECORDS BEGAN IN 1946',kind='war',era='now')
event(5,'1 APRIL 2026','T-MINUS',[S(I('art_pad'),5,(.5,.62,1.0),(.5,.34,1.10),ez='io',g=N(NAT,con=1.12)),S(I('art_ign'),5,(.52,.62,1.15),(.52,.52,1.55),ez='in_',g=N(NAT,con=1.14,shk=.6,cutblack=5),fx='whipD')],era='now')
# ================= 288-319 · DROP 2 =================
event(9.5,'1 APRIL 2026','ARTEMIS II',[S(I('art_lift1'),3,(.5,.50,1.0),(.5,.42,1.10),g=N(NAT,punch=0,bloom=.7,bri=.84),fx='big:2026,now,15'),S(I('art_wide'),3,(.55,.55,1.04),(.52,.45,1.25),g=N(NAT,bloom=1.0,bri=1.12)),S(I('art_lift3'),4,(.5,.62,1.0),(.5,.40,1.12),g=N(NAT,bloom=.8,bri=.88)),S(I('art_lift2'),3,(.5,.70,1.0),(.5,.40,1.05),g=N(NAT,bloom=1.3)),S(I('art_ir'),3,(.45,.50,1.02),(.55,.47,1.22),g=N(BW,split='neutral')),S(I('art_sep'),3,(.5,.5,1.0),(.5,.5,1.15),rot=(-4,3),g=N(SP,con=1.1),box=(.13,.115,1,.985))],sub='FIRST CREW TO THE MOON SINCE 1972',era='now')
event(6.5,'6 APRIL 2026','252,756 MILES FROM EARTH',[S(I('media/nasa/art002e013361.jpg'),3,(.5,.52,1.05),(.5,.50,1.20),g=N(NAT,con=1.08)),S(I('media/nasa/art002e009288.jpg'),4,(.5,.60,1.0),(.5,.55,1.22),g=N(SP,con=1.12)),S(I('media/nasa/art002e021110.jpg'),4,(.45,.5,1.0),(.56,.5,1.18),g=N(SP,con=1.12)),S(I('media/nasa/art002e009276.jpg'),2,(.42,.5,1.0),(.46,.5,1.10),g=N(SP,con=1.12))],sub='THE FARTHEST HUMANS HAVE EVER BEEN',era='now')
event(8,'8.3 BILLION OF US','TODAY',[S(Q('crowd'),16,(.5,.5,1.0),(.5,.5,1.0),ez='lin',g=N(D3,punch=.4,pulse=.35,shake=.25,bloom=1.0,bri=1.12,lift=(36,9,.55)),fx='soft')],sub='EACH FIGURE IS ONE MILLION PEOPLE',era='now')
event(8,'8.3 BILLION OF US','TODAY',[S(Q('crowd'),16,(.5,.5,1.0),(.5,.5,1.0),start=95,rate=0,ez='lin',g=N(SP,punch=0,pulse=.22,shake=0,sat=1.0,con=1.0),fx='soft earthx',tag='PHOTO · REID WISEMAN / NASA, 2 APRIL 2026')],sub='SEEN BY THE ARTEMIS II CREW, 2 APRIL 2026',era='now')
# ================= PORTRAIT (9:16) =================
# Same cut, same frames. Stills are framed automatically from the landscape framing (engine.vframe); these need a hand: {key: [per appearance: None | (from, to)]}
VF=dict(impact=[((.5,.5,1.0),(.5,.545,1.20))],tiktaalik=[((.70,.5,1.0),(.29,.5,1.03),'io')],lucyw=[((.5,.215,1.75),(.5,.37,1.0))],jesusw=[((.5,.5,1.0),(.5,.38,1.20))],sennedjem=[((.29,.5,1.0),(.64,.5,1.03),'io')],cuneiform=[((.46,.42,1.0),(.53,.5,1.25))],issus=[None,((.275,.46,1.8),(.285,.47,2.05)),((.69,.40,1.8),(.68,.41,2.05))],
 pollice=[((.36,.5,1.0),(.43,.5,1.08)),((.335,.54,1.5),(.33,.53,1.75))],genghis=[((.5,.48,1.0),(.5,.44,1.08))],adam2=[((.42,.5,1.0),(.47,.5,1.06)),None],fleming=[None,((.60,.71,1.85),(.62,.70,2.15))],empire=[((.36,.5,1.0),(.40,.47,1.15)),((.36,.49,1.6),(.34,.47,1.42))],
 gagarin=[((.5,.44,1.06),(.5,.41,1.14))],a11launch=[((.5,.64,1.10),(.5,.5,1.0))],jobs=[((.5,.5,1.0),(.5,.5,1.05))],nehru2=[((.36,.5,1.0),(.21,.42,1.36))])
if VERT:
    seen={}
    for x in SH:
        k=name_of(x); i=seen[k]=seen.get(k,-1)+1
        if x.src.startswith('img:') and k in VF and VF[k][i]: x.v=VF[k][i][:2]; x.ez=(VF[k][i]+(x.ez,))[2]
        if k in('lucyw','jesusw'): x.vs='img:'+k[:-1]                       # the landscape cut pads these tall pictures; portrait shows them whole
        if k=='tiktaalik': x.vw=.56; x.fx=''                              # its pan replaces the whip, which flickered over the bright sand
        if k=='impact': x.vw=.50                                            # keeps the white-hot glow above the date instead of behind it
        if k=='flyer': x.v=((.483,.5,1.0),(.483,.5,1.0))                      # keeps Wilbur, running at the wingtip, inside the frame
        if k=='a11launch': x.vm='full'
        if k=='jobs': x.vw=.46                                              # shallower window, so the whole word on the screen fits
        if k in('trin1','trin2','trin3','trin4','hiroshima','blackhole','jobs','f9land','art_ir','art_sep','deepfield') or k.startswith('media/nasa/art002e0') and 'e013361' not in k: x.g={**x.g,'tail':1}
        if k in('iwojima','mandela_b'): x.g={**x.g,'tail':.8}
assert EV[-1]['f1']==TOTAL,(EV[-1]['f1'],TOTAL)
for b in (32,64,96,128,160,192,224,256,288): assert any(e['f0']==b*BEAT for e in EV),b
