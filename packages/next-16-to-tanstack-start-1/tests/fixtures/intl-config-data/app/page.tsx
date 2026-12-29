export default function Page() {
  return <main>
    <p data-value="joined">{process.env.GARDEN_JOINED}</p>
    <p data-value="label">{process.env.GARDEN_LABEL}</p>
    <p data-value="trail">{process.env.GARDEN_TRAIL}</p>
  </main>;
}
