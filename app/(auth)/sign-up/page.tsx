import type { Metadata } from "next";
import SignUpForm from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Sign up" };

const SignUpPage = () => {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-12">
      <SignUpForm />
    </div>
  );
};

export default SignUpPage;
