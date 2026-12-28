export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="font-serif text-3xl font-bold text-[#0A0A0A] border-b border-[#0A0A0A] pb-5">
        Account &amp; Profile
      </h1>
      {children}
    </div>
  );
}
