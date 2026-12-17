import { save } from "../actions";
export default function Page() {
  return <form action={async () => { "use server"; await save("x"); }} />;
}
