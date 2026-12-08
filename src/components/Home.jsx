import React from "react";
import Hero from "./Hero";
import Journey from "./Journey";

const Home = () => {
  return (
    <>
      <Hero videoSrc="/hero-video.mp4" />
      <Journey />
    </>
  );
};

export default Home;