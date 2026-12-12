type Props = { title?: string; kind?: string; loud?: boolean };
export function Card({ title = "Hello", kind: variant = "info", loud = false }: Props) {
  return <article data-kind={variant}>{loud ? title?.toUpperCase() : title}</article>;
}

const app = <Card />;
