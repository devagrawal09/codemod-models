'use client';
import css from 'styled-jsx/css';

const localRules = css`.external { border-top: 3px solid rgb(75, 45, 65); }`;

function Dynamic({tone}: {tone: string}) {
  return <div data-scope="dynamic" className="sample">Dynamic
    <style jsx>{`.sample { color: ${tone}; }`}</style>
  </div>;
}

function External() {
  return <div data-scope="external" className="external">External
    <style jsx>{localRules}</style>
  </div>;
}

function Global() {
  return <div data-scope="global" className="garden-global">Global
    <style jsx global>{`.garden-global { color: rgb(90, 77, 39); }`}</style>
  </div>;
}

export default function Extra({tone}: {tone: string}) {
  return <aside><Dynamic tone={tone} /><External /><Global /></aside>;
}
