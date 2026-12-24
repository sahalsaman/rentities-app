import { formatDate } from "@/lib/format";

/** The agreement as both sides see it. */
export function AgreementText({ agreement }: { agreement: any }) {
  return (
    <div className="space-y-4">
      {agreement.clauses.map((clause: any, index: number) => (
        <div key={index}>
          <h3 className="text-sm font-bold text-foreground">{index + 1}. {clause.heading}</h3>
          <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{clause.text}</p>
        </div>
      ))}
      <p className="border-t border-border pt-3 text-xs text-muted-foreground">
        Version {agreement.version}, sent {formatDate(agreement.createdAt)}
      </p>
    </div>
  );
}
