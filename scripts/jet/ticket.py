# the boarding pass on the cabin's table
import random
from PIL import Image,ImageDraw,ImageFont
F=lambda n:ImageFont.truetype('../../app/fonts/InstrumentSerif-Regular.ttf',n); T=(20,92,98); INK=(27,20,16)
im=Image.new('RGB',(2000,840),(251,243,226)); d=ImageDraw.Draw(im); d.rectangle((0,0,2000,150),fill=T)
d.text((60,18),'Boarding pass',font=F(110),fill=(251,243,226)); d.text((1500,18),'Gate 05',font=F(110),fill=(251,243,226)); d.text((60,200),'Idea',font=F(210),fill=INK); d.text((760,200),'Launch',font=F(210),fill=INK)
d.line((470,335,690,335),fill=(200,140,40),width=9); d.polygon([(690,312),(735,335),(690,358)],fill=(200,140,40))
for x,a,b in ((60,'Passenger','You'),(620,'Seat','1A'),(980,'Pilot','Azizbek')): d.text((x,470),a,font=F(64),fill=(122,109,92)); d.text((x,540),b,font=F(110),fill=INK)
random.seed(3); x=60
while x<1420: w=random.choice((5,5,9,14)); d.rectangle((x,700,x+w,800),fill=INK); x+=w+random.choice((6,9,13))
d.line((1480,170,1480,840),fill=(190,176,150),width=4); d.text((1530,230),'05',font=F(330),fill=T); im.save('ticket.png')
