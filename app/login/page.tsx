import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <>
      {/* Canvas for manta ray animation */}
      <canvas
        id="school"
        aria-hidden="true"
        suppressHydrationWarning
        style={{
          position: "fixed",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* Login page */}
      <div
        style={{
          minHeight: "100vh",
          width: "100%",
          display: "grid",
          placeItems: "center",
          padding: "24px 16px",
          background:
            "radial-gradient(1200px 600px at 80% -10%, rgba(255,171,36,.18), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(255,88,45,.12), transparent 60%), #f7f7f7",
          position: "relative",
          zIndex: 1,
        }}
      >
        {/* Card */}
        <div
          style={{
            background: "#fff",
            border: "1px solid #ebe8e4",
            borderRadius: 24,
            padding: "36px 32px 28px",
            width: "min(400px, 100%)",
            boxShadow: "0 24px 64px rgba(45,43,43,.10), 0 2px 8px rgba(45,43,43,.06)",
            textAlign: "center",
          }}
        >
          {/* Logo */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/symbol.png" alt="ForeToday" width={56} height={56} style={{ display: "block" }} />
          </div>

          {/* Brand label */}
          <p
            style={{
              fontSize: 11,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "#fe6d00",
              margin: "0 0 4px",
              fontWeight: 500,
            }}
          >
            Core Performance
          </p>

          {/* Headline */}
          <h1
            style={{
              fontSize: 22,
              fontWeight: 500,
              margin: "0 0 4px",
              letterSpacing: "-0.01em",
              color: "#2d2b2b",
            }}
          >
            Better Performance,
          </h1>
          <h1
            style={{
              fontSize: 22,
              fontWeight: 500,
              margin: "0 0 20px",
              letterSpacing: "-0.01em",
              background: "linear-gradient(90deg, #ff582d, #fe6d00 60%, #ffab24)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}
          >
            Start Today
          </h1>

          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>

          {/* Footer note */}
          <p style={{ fontSize: 12.5, color: "#9e9b97", margin: "16px 0 0" }}>
            ใช้ได้เฉพาะอีเมล @foretoday.asia
          </p>
        </div>
      </div>

      {/* Manta ray school animation */}
      <script
        dangerouslySetInnerHTML={{
          __html: `
(function(){
  const canvas = document.getElementById('school');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let W=0,H=0,dpr=1,fish=[],start=0,raf=0,timer=0;
  const EVERY=10*60*1000,FIRST=3000,COUNT=80;
  const resize=()=>{dpr=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+'px';canvas.style.height=H+'px';};
  addEventListener('resize',resize);resize();
  const rnd=(a,b)=>a+Math.random()*(b-a);
  const LAYERS=[
    {share:.5,size:[18,34],alpha:[.04,.07],speed:.6,color:[120,120,124]},
    {share:.35,size:[40,66],alpha:[.065,.09],speed:.82,color:[85,85,90]},
    {share:.15,size:[90,150],alpha:[.09,.13],speed:1.1,color:[45,43,43]},
  ];
  function spawn(){
    fish=[];
    const heading=rnd(-2.55,-2.35);
    for(let i=0;i<COUNT;i++){
      const r=Math.random();let acc=0,L=LAYERS[0];
      for(const l of LAYERS){acc+=l.share;if(r<=acc){L=l;break;}}
      const size=rnd(...L.size);
      const spread=0.55+(1-L.speed)*0.4;
      fish.push({L,size,alpha:rnd(...L.alpha),ox:rnd(-1,1)*W*0.6*spread,oy:rnd(-1,1)*H*0.55*spread,lag:rnd(0,0.18),phase:rnd(0,Math.PI*2),freq:rnd(0.38,0.7)*(0.85+0.3*L.speed),drift:rnd(-0.15,0.15),wob:rnd(0,Math.PI*2),heading});
    }
    fish.sort((a,b)=>a.size-b.size);
  }
  const f1=n=>n.toFixed(2);
  function logoPath(sx,dy){
    const L=x=>f1(32-(32-x)*sx),R=x=>f1(32+(x-32)*sx);
    return 'M32 12 L35.4 8.8 Q'+R(50)+' '+f1(6.5+dy*.3)+' '+R(63.5)+' '+f1(23.5+dy)+' Q'+R(48.5)+' '+f1(22.5+dy*.5)+' 40.5 33 L33.2 43.5 L30.8 43.5 L23.5 33 Q'+L(15.5)+' '+f1(22.5+dy*.5)+' '+L(0.5)+' '+f1(23.5+dy)+' Q'+L(14)+' '+f1(6.5+dy*.3)+' 28.6 8.8 Z';
  }
  function manta(f,x,y,ang,ph){
    const beat=Math.sin(ph),lift=Math.cos(ph);
    const sx=0.8+0.2*lift,dy=5*beat,sway=2.5*Math.sin(ph-2);
    const[cr,cg,cb]=f.L.color;
    ctx.save();
    ctx.translate(x,y);ctx.rotate(ang+Math.PI/2+0.04*Math.sin(ph*0.5+f.wob));
    const k=f.size/64;ctx.scale(k,k);ctx.translate(-32,-30);
    ctx.fillStyle='rgba('+cr+','+cg+','+cb+','+f.alpha+')';
    ctx.fill(new Path2D(logoPath(sx,dy)));
    ctx.fill(new Path2D('M30.8 42 Q'+f1(31.2+sway*.4)+' 60 '+f1(38.5+sway)+' 80 Q'+f1(33.6+sway*.4)+' 60 33.2 42 Z'));
    ctx.restore();
  }
  const DURATION=38000;
  function frame(now){
    const t=(now-start)/DURATION;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    if(t>=1.3){ctx.clearRect(0,0,W,H);raf=0;canvas.style.opacity=0;return;}
    const secs=(now-start)/1000;
    const D=Math.hypot(W,H)+500,dx=Math.cos(fish[0]?.heading||-2.45),dy_=Math.sin(fish[0]?.heading||-2.45);
    for(const f of fish){
      const q=(t-f.lag)*(0.75+0.45*f.L.speed);
      const ang=f.heading+f.drift*0.25+0.06*Math.sin(secs*0.3+f.wob);
      const along=-D/2+D*q;
      const x=W/2+dx*along-dy_*f.oy+dx*f.ox*0.35+Math.sin(secs*0.25+f.wob)*18;
      const y=H/2+dy_*along+dx*f.oy+dy_*f.ox*0.35+Math.cos(secs*0.2+f.wob)*12;
      if(x<-150||y<-150||x>W+150||y>H+150)continue;
      const ph=f.phase+secs*f.freq*Math.PI*2;
      manta(f,x,y,ang,ph);
    }
    raf=requestAnimationFrame(frame);
  }
  function launch(){canvas.style.opacity=1;spawn();start=performance.now();if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);}
  timer=setTimeout(launch,FIRST);
  setInterval(()=>{timer=setTimeout(launch,0);},EVERY);
})();
          `,
        }}
      />
    </>
  );
}
