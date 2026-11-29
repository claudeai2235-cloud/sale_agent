/** Public legal pages (required by Meta to switch the Messenger app to Live mode). */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-10 text-[15px] leading-7 text-gray-800">
      <h1 className="mb-1 text-2xl font-bold">{title}</h1>
      <p className="mb-8 text-sm text-gray-500">Last updated / နောက်ဆုံးပြင်ဆင်: {updated}</p>
      <div className="space-y-6 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
      <p className="mt-10 border-t pt-4 text-xs text-gray-500">Thiri AI Sales Agent · thiri-sales-agent.vercel.app</p>
    </main>
  );
}
