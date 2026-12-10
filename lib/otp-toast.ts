import toast from "react-hot-toast";

/** Shows the OTP in a toast when the server echoed it (testing aid). Returns true if shown. */
export function showOtpToast(otp?: string) {
  if (!otp) return false;
  toast.success(`Your OTP is ${otp}`, { duration: 30000, id: "otp-code" });
  return true;
}
