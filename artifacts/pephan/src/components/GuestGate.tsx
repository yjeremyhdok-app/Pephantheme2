type Props = {
  children: React.ReactNode;
  feature?: string;
  inline?: boolean;
};

export function GuestGate({ children }: Props) {
  return <>{children}</>;
}
