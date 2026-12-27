"""consecutive frames as a strip: qa_strip.py out.jpg start count step cols width"""
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from timeline import *
out,a,n,st,cols,w=sys.argv[1],*[int(v) for v in sys.argv[2:7]]; h=w*H//W; o=np.zeros((((n+cols-1)//cols)*h,cols*w,3),np.uint8)
for i in range(n): f=a+i*st; im=cv2.resize(frame(f),(w,h),interpolation=cv2.INTER_AREA); cv2.putText(im,str(f),(4,14),0,.45,(0,255,255),1); o[(i//cols)*h:(i//cols+1)*h,(i%cols)*w:(i%cols+1)*w]=im
cv2.imwrite(out,o,[1,86])
