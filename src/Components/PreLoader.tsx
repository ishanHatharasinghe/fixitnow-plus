import React from "react";
import logo from "../assets/logo.png";

// Shows the FixItNow brand while the application is loading.
const Preloader: React.FC = () => {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#FFFFFF] px-4">
      <div className="font-rostex  flex flex-col items-center space-y-2 text-center w-full max-w-md">
        <div className=" relative w-40 md:w-64 flex items-center justify-center">
          <img src={logo} alt="Logo" className="w-full h-auto object-contain" />
        </div>

        <h1 className="text-xl md:text-3xl tracking-wide md:tracking-wider text-[#FF5A00] font-poppins">
          LOADING...
        </h1>

        <h1 className="text-3xl sm:text-4xl md:text-6xl tracking-normal sm:tracking-widest text-[#0072D1] font-rostex break-words">
          FIXITNOW
        </h1>
      </div>
    </div>
  );
};

export default Preloader;
