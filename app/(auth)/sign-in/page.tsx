import type { Metadata } from "next";
import SignInForm from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

const SignInPage = () => {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <SignInForm />
    </div>
  );
};

export default SignInPage;
