import test from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/math-engine.js";
test("arithmetic precedence",()=>{assert.equal(calculate("2+3*4"),14);assert.equal(calculate("(2+3)*4"),20);});
test("roots and powers",()=>{assert.equal(calculate("sqrt(81)"),9);assert.equal(calculate("2^3"),8);});
test("division by zero",()=>{assert.throws(()=>calculate("4/0"),/Деление на ноль/);});
