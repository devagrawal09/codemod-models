'use client';
export default function Blue() {
  return <section><div data-scope="blue" className="tile">Blue</div>
    <style jsx>{`
      .tile { color: rgb(20, 60, 180); animation: drift 7s linear infinite; }
      @keyframes drift { from { transform: translateX(0); } to { transform: translateX(10px); } }
    `}</style>
  </section>;
}
