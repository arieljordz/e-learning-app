/** The label of a button with an optional decorative icon before or after it. */
export default function ButtonContent({ icon: Icon, iconEnd: IconEnd, children }) {
  return (
    <>
      {Icon && <Icon aria-hidden="true" className="size-5 shrink-0" />}
      {children}
      {IconEnd && <IconEnd aria-hidden="true" className="size-5 shrink-0" />}
    </>
  );
}
