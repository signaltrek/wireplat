# Independent check: radiation resistance ratio of a short dipole over lossy half-space
# from the exact Sommerfeld integral for a Hertzian dipole. Shares no code with NEC.
# Writes test/exact-ground.json, which the test suite compares with the solver.
import math,cmath,json,os
from scipy.integrate import quad
C=299.792458
def exact(h_wl,eps,sig,f,ori):
    e=complex(eps,-sig/(2*math.pi*f*1e6*8.8541878e-12))   # exp(+jwt)
    kh=2*math.pi*h_wl
    def refl(s,sz):
        s1=cmath.sqrt(e-s*s); s1=s1 if s1.imag<=0 else -s1
        return (sz-s1)/(sz+s1),(e*sz-s1)/(e*sz+s1)  # rs, rp (PEC: -1,+1)
    def g(s,sz):
        rs,rp=refl(s,sz); ph=cmath.exp(-2j*kh*sz)
        return (rs-sz*sz*rp)*ph if ori=='h' else s*s*rp*ph
    # propagating: s=sin t, ds/sz=dt ; evanescent: s=cosh u, sz=-j sinh u, ds/sz = j du
    a=quad(lambda t:(math.sin(t)*g(math.sin(t),complex(math.cos(t),0))).real,0,math.pi/2,limit=400)[0]
    U=math.asinh(max(3,20/kh))
    b=quad(lambda u:(1j*math.cosh(u)*g(math.cosh(u),complex(0,-math.sinh(u)))).real,0,U,limit=2000)[0]
    return 1+(0.75 if ori=='h' else 1.5)*(a+b)

if __name__=='__main__':
    out=[]
    for g,e,sg in (('veryPoor',5,.001),('average',13,.005),('veryGood',20,.0303),('sea',81,5)):
        for ori in 'hv':
            for h in (.03,.05,.1,.25):
                for f in (3.6,14.1,28.4): out.append(dict(ground=g,ori=ori,h=h,f=f,ratio=round(exact(h,e,sg,f,ori),5)))
    p=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','test','exact-ground.json')
    open(p,'w').write(json.dumps(out).replace('}, ','},\n')+'\n'); print(len(out),'values')
