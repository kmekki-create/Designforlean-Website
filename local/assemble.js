"use strict";

var fs = require("fs");
var path = require("path");

var dir = __dirname;
var scoring = fs.readFileSync(path.join(dir, "scoring.js"), "utf8");
var ui = fs.readFileSync(path.join(dir, "ui.js"), "utf8");
var content = fs.readFileSync(path.join(dir, "content.json"), "utf8").replace(/</g, "\\u003c");

var html = fs.readFileSync(path.join(dir, "shell.html"), "utf8")
  .replace("/*__CONTENT__*/", content)
  .replace("/*__SCORING__*/", scoring)
  .replace("/*__UI__*/", ui);

fs.writeFileSync(path.join(dir, "trustee-leader-assessment.html"), html);
console.log("wrote trustee-leader-assessment.html", html.length);
