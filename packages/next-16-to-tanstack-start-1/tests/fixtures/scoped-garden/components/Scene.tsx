'use client';
import {useEffect, useState} from 'react';
import Amber from './Amber';
import Blue from './Blue';
import Extra from './Extra';
export default function Scene() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return <main data-hydrated={hydrated ? 'yes' : 'no'}>
    <Amber visible /><Blue /><div data-scope="outside" className="tile">Outside</div>
    <Extra tone="rgb(40, 70, 90)" />
  </main>;
}
