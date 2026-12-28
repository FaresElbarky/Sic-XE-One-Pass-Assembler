 One-Pass SIC/XE Assembler

A modified SIC/XE machine assembler with a single pass strategy.
handout. It first rearranges the source (R1), and then reads the rearranged source
Reads the program, outputs the object program (H, T, E records) and a trace, once, line by line.
It contains two front-ends using the same engine (`assembler.js`):

executed, with the currently executing one highlighted.A web player (bonus: graphical interface) showing each line being executed, and the currently executing line highlighted.
  After every step, the assembled table, SYMTAB, the table of literals, LITTAB and the object program are printed;
species occurrences, species richness, and species diversity to the three output files.
  Errors will be displayed on console.

There is no need to build anything nor any external libraries are required.

## Requirements

For the web player, any modern web browser (tested with Chromium).
* Command line runner: Any recent lts version of node.js (14 or higher).

To use the command-line version, run the following command:

```
node cli.js TESTFW.txt            # outputs go in the current folder
node cli.js TESTFW.txt out        # outputs go in the folder "out"
```

It will put it on the next to the selected output folder:

| File                           | Content                                              |
|--------------------------------|------------------------------------------------------|
| `TESTFW_student_obj.txt`       | object program (H, T, E records)                     |
R1 report and state after each line (R7) | `TESTFW_student_trace.txt` |
The source after rearranging with R1, stored in a text file.The source after the rearrangement performed by R1 with the help of R1, saved as a text file.

This is the R1 report that appears on the console, program length and each error along with the console.
line number (R8). The return value is 0 if no errors, and 1 if there are errors.

Run the web player.Click on the web player.

Open index.html in a browser (double click it - no server required).
Copy a file from the file list.Copy a file from the file list by pressing Choose a source file (or dropping a file on it), or by clicking one of the
   built-in examples.
Click on Play or step using the arrows. Space plays or pauses, Home goes
   to the overview, End jumps to the last step.
The same 3 files are downloaded with 4. **Download outputs**.

## Files

| File             | Purpose                                                        |
|------------------|----------------------------------------------------------------|
- assembler.js: the assembler (parser, R1, one pass engine, object writer, trace) |
| `cli.js`         | command-line runner                                            |
| `index.html`, `app.js`, `style.css` | the web player                              |
| `samples.js`     | built-in example programs for the player                       |
| `TESTFW.txt`     | the test program from the handout                              |

## Notes

The layout of sources is as in `TESTFW.txt`: labels are in column 1, instructions are indented.
  performs a comment, lines begin with a period.
* Prefix `+` makes format 4, prefix `&` makes format 6. Formats 1, 2 and 5 take
  A prefix is not reported if it is not added to them.
Even if there is an error in a statement, it will still not generate any code, but the location counter will.
  advances by the size the statement would have had.