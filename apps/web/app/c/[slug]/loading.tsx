/**
 * The card's shape while it loads, so nothing jumps when it arrives. The card's
 * colours are not known yet, so it keeps to greys that sit in light and dark.
 */
export default function Loading() {
  return (
    <main className="min-h-[100dvh] bg-[#e9ecf0] sm:px-4 sm:py-10 [@media(prefers-color-scheme:dark)]:bg-[#0c0c0e]" aria-busy="true">
      <div className="mx-auto w-full max-w-[440px] overflow-hidden bg-[#8884]/10 sm:rounded-[20px]">
        <div className="h-[300px] animate-pulse rounded-b-[30px] bg-[#8882]" />
        <div className="grid grid-cols-4 gap-y-5 px-[18px] pt-6">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="mx-auto h-[62px] w-[62px] animate-pulse rounded-[15px] bg-[#8882]" />
          ))}
        </div>
        <div className="mt-10 grid grid-cols-[1.25fr_1fr] gap-2 px-[18px] pb-4">
          <div className="h-14 animate-pulse rounded-[17px] bg-[#8883]" />
          <div className="h-14 animate-pulse rounded-[17px] bg-[#8881]" />
        </div>
      </div>
    </main>
  );
}
