export function PageHeading(props: { title: string; subtitle: string }) {
  return (
    <header>
      <h1 className="text-3xl font-semibold tracking-tight text-balance rtl:tracking-normal">
        {props.title}
      </h1>
      <p className="mt-1 text-pretty text-muted">{props.subtitle}</p>
    </header>
  );
}
