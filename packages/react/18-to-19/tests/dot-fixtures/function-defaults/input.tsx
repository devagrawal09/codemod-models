type Props = { title?: string; kind?: string; loud?: boolean };
export function Card({ title, kind: variant, loud = false }: Props) {
  return <article data-kind={variant}>{loud ? title?.toUpperCase() : title}</article>;
}
Card.defaultProps = { title: "Hello", kind: "info" };
const app = <Card />;
