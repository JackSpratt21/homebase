// Short summaries for each college topic, to read before the lectures start.
// They are general, not from my lecturers. Each entry is: title, then [module, study plan name, text].
'use strict';

const SUMMARIES = {
  'Setup, variables and loops': [
    'C Programming',
    'Setup, variables and loops',
    `A C program is compiled before it runs. The compiler turns your \`.c\` file into a program, and you run that. Every program starts at \`main\`.

Every variable has a type you choose. \`int\` is a whole number, \`double\` is a decimal, \`char\` is one character. A variable holds rubbish until you give it a value.

\`\`\`
#include <stdio.h>

int main(void) {
    int total = 0;
    for (int i = 1; i <= 5; i++) {
        total += i;
    }
    printf("Total: %d\\n", total);
    return 0;
}
\`\`\`

## Remember
- Compile with \`gcc -Wall main.c -o main\`. \`-Wall\` shows warnings.
- \`%d\` prints an int, \`%f\` a double, \`%c\` a char, \`%s\` a string.
- \`scanf("%d", &n)\` needs the \`&\`, because it has to know where to put the number.
- Dividing two ints drops the decimals, so \`7 / 2\` is 3.

## Explain it out loud
- What does the compiler do?
- Why does scanf need an & in front of an int?
- What is 7 / 2 in C, and why?`
  ],
  Functions: [
    'C Programming',
    'Functions',
    `A function has a return type, a name and parameters. Use \`void\` when it returns nothing.

C passes copies. If a function changes its parameter, the original does not change. To change the original, pass its address, which is where [[Pointers]] come in.

\`\`\`
#include <stdio.h>

int square(int n);

int main(void) {
    printf("%d\\n", square(4));
    return 0;
}

int square(int n) {
    return n * n;
}
\`\`\`

## Remember
- The line above \`main\` is a prototype. It tells the compiler the function exists before it is used.
- Variables made inside a function disappear when it ends.
- Never return the address of a local variable.

## Explain it out loud
- What is a function prototype for?
- Why does changing a parameter not change the original variable?`
  ],
  Arrays: [
    'C Programming',
    'Arrays',
    `An array is a row of values of the same type, sitting side by side in memory. Counting starts at 0, so an array of 5 goes from 0 to 4.

C does not check if you go past the end. It might crash, or quietly change something else. This is one of the most common bugs in C.

\`\`\`
#include <stdio.h>

int main(void) {
    int marks[5] = {60, 72, 55, 81, 90};
    int count = sizeof marks / sizeof marks[0];
    for (int i = 0; i < count; i++) {
        printf("%d\\n", marks[i]);
    }
    return 0;
}
\`\`\`

## Remember
- Loop with \`i < count\`, not \`i <= count\`.
- Passing an array to a function passes the address of its first item, so the function can change the original.
- Pass the length as well, because \`sizeof\` does not work inside the function.

## Explain it out loud
- What happens if you read past the end of an array?
- Why do you pass the length of an array to a function?`
  ],
  Strings: [
    'C Programming',
    'Strings',
    `A string in C is an array of \`char\` that ends with a hidden \`'\\0'\`. That marker is how functions know where to stop.

So "cat" needs 4 spaces, not 3. Forgetting the extra one is a classic mistake.

\`\`\`
#include <stdio.h>
#include <string.h>

int main(void) {
    char name[20];
    fgets(name, sizeof name, stdin);
    name[strcspn(name, "\\n")] = '\\0';
    if (strcmp(name, "Jack") == 0) {
        printf("Hi Jack, %zu letters\\n", strlen(name));
    }
    return 0;
}
\`\`\`

## Remember
- Compare with \`strcmp\`, which gives 0 when they match. \`==\` only compares addresses.
- \`strlen\` does not count the \`'\\0'\`.
- \`fgets\` is safer than \`gets\` or a plain \`scanf("%s")\`, because it has a limit.

## Explain it out loud
- What is the '\\0' at the end of a string for?
- Why can you not compare two strings with ==?`
  ],
  Pointers: [
    'C Programming',
    'Pointers',
    `A pointer is a variable that holds an address, meaning where another variable lives in memory.

\`&x\` means the address of x. \`*p\` means the value at the address in p.

\`\`\`
#include <stdio.h>

void add_one(int *n) {
    *n = *n + 1;
}

int main(void) {
    int x = 5;
    add_one(&x);
    printf("%d\\n", x);
    return 0;
}
\`\`\`

This prints 6. The function was given the address, so it changed the real x.

## Remember
- \`int *p = NULL;\` means it points at nothing yet. Check for NULL before using it.
- Using \`*p\` before p points somewhere real can crash the program.

## Explain it out loud
- What is a pointer?
- What is the difference between & and *?
- How can a function change a variable in main?`
  ],
  'Pointers with arrays': [
    'C Programming',
    'Pointers with arrays',
    `In most places an array's name acts as the address of its first item. So \`a[2]\` and \`*(a + 2)\` mean the same thing.

Adding 1 to a pointer moves it by one item, not one byte. For an \`int\` that is usually 4 bytes.

\`\`\`
#include <stdio.h>

int sum(const int *a, int length) {
    int total = 0;
    for (int i = 0; i < length; i++) {
        total += a[i];
    }
    return total;
}

int main(void) {
    int nums[] = {1, 2, 3, 4};
    printf("%d\\n", sum(nums, 4));
    return 0;
}
\`\`\`

## Remember
- An array is not a pointer. An array is the storage, a pointer only says where something is.
- You can point a pointer somewhere else. You cannot do that with an array name.
- \`const\` means the function promises not to change the values.

## Explain it out loud
- Why do a[2] and *(a + 2) give the same value?
- What is the difference between an array and a pointer?`
  ],
  'Structs and malloc': [
    'C Programming',
    'Structs and malloc',
    `A struct groups different values under one name, a bit like a class with no methods.

\`malloc\` asks for memory while the program runs, for when you don't know the size in advance. It stays yours until you call \`free\`.

\`\`\`
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int id;
    double grade;
} Student;

int main(void) {
    Student *s = malloc(sizeof *s);
    if (s == NULL) {
        return 1;
    }
    s->id = 1;
    s->grade = 68.5;
    printf("%d %.1f\\n", s->id, s->grade);
    free(s);
    return 0;
}
\`\`\`

## Remember
- Use \`.\` on a struct and \`->\` on a pointer to a struct.
- Every \`malloc\` needs one \`free\`. Forgetting it is a memory leak.
- Don't use memory after freeing it, and don't free it twice.

## Explain it out loud
- What does malloc do, and why do you need free?
- When do you use -> instead of a dot?
- What is a memory leak?`
  ],
  'Probability basics': [
    'Probability and Statistics',
    'Basics',
    `A probability is between 0 (never) and 1 (always). If every outcome is equally likely, it is the ones you want divided by all of them.

**And:** if two events don't affect each other, multiply. Two sixes in a row is 1/6 × 1/6 = 1/36.

**Or:** add them, then take away the overlap so it isn't counted twice. P(A or B) = P(A) + P(B) − P(A and B).

**Given:** P(A given B) means the chance of A once you know B happened. It is P(A and B) ÷ P(B).

## Example
A class has 20 students. 12 do Java, 8 do C, and 5 of those do both. Pick someone who does C. The chance they also do Java is 5/8.

## Remember
- The chance of something not happening is 1 minus the chance it does.
- "At least one" is usually easiest as 1 minus the chance of none.

## Explain it out loud
- What does conditional probability mean?
- When can you multiply two probabilities?
- Why do you take away the overlap for "or"?`
  ],
  'Averages and spread': [
    'Probability and Statistics',
    'Averages and spread',
    `The **mean** is the total divided by how many there are. The **median** is the middle value once they are in order. The **mode** is the most common.

One extreme value drags the mean but barely moves the median. That is why house prices are often given as a median.

**Standard deviation** says how spread out the values are around the mean. Small means they are bunched together. Variance is the standard deviation squared.

## Example
For 2, 4, 4, 6, the mean is 4. The distances from the mean are −2, 0, 0, 2. Squared, they are 4, 0, 0, 4, which average to 2. So the variance is 2 and the standard deviation is about 1.41.

## Remember
- For a sample, divide by n − 1 instead of n. Check which one the question wants.

## Explain it out loud
- What does a standard deviation tell you?
- When is the median better than the mean?`
  ],
  Distributions: [
    'Probability and Statistics',
    'Distributions',
    `A distribution shows every possible value and how likely each one is. The chances add up to 1.

**Binomial:** counts successes in a fixed number of tries, each with the same chance. For example, heads in 10 flips. Its mean is n × p.

**Poisson:** counts how many times something happens in a set time, when you know the average. For example, calls in an hour.

**Normal:** the bell curve. About 68% of values are within 1 standard deviation of the mean, 95% within 2, and 99.7% within 3.

## Remember
- A z-score is (value − mean) ÷ standard deviation. It says how many standard deviations away a value is.
- Fixed number of tries means binomial. A rate over time means Poisson.

## Explain it out loud
- How do you know a question is binomial?
- What does a z-score of 2 mean?`
  ],
  Inheritance: [
    'Object-Oriented Programming',
    'Inheritance',
    `Inheritance lets one class build on another. The child gets what the parent has, then adds to it or changes it.

Use it when the child really is a kind of the parent. A Dog is an Animal. A Car has an Engine, so that should be a field instead.

\`\`\`
class Animal {
    private final String name;

    Animal(String name) {
        this.name = name;
    }

    String speak() {
        return name + " makes a sound";
    }
}

class Dog extends Animal {
    Dog(String name) {
        super(name);
    }

    @Override
    String speak() {
        return super.speak() + ": woof";
    }
}
\`\`\`

## Remember
- \`super(...)\` calls the parent's constructor, and comes first.
- \`Animal a = new Dog("Rex");\` is allowed. \`a.speak()\` runs the Dog version. That is polymorphism.
- A class can only extend one class.

## Explain it out loud
- What is inheritance?
- What is polymorphism?
- When should you use a field instead of extending a class?`
  ],
  Interfaces: [
    'Object-Oriented Programming',
    'Interfaces',
    `An interface is a promise. It lists what a class can do without saying how. Any class that implements it has to supply the methods.

This lets your code work with anything that keeps the promise, without caring which class it is.

\`\`\`
interface Payable {
    double amountDue();
}

class Invoice implements Payable {
    private final double total;

    Invoice(double total) {
        this.total = total;
    }

    @Override
    public double amountDue() {
        return total;
    }
}
\`\`\`

## Remember
- A class can implement many interfaces but extend only one class.
- An abstract class can hold fields and shared code. Use it when the classes are closely related.
- \`List\` is an interface and \`ArrayList\` is one class that implements it.

## Explain it out loud
- When would you use an interface?
- How is an interface different from an abstract class?`
  ],
  'Collections and exceptions': [
    'Object-Oriented Programming',
    'Collections and exceptions',
    `**Collections** hold groups of objects and grow as needed. A \`List\` keeps order and allows repeats. A \`Set\` has no repeats. A \`Map\` looks up a value by its key.

**Exceptions** are how Java reports a problem. Put risky code in \`try\` and deal with the problem in \`catch\`. \`finally\` runs either way.

\`\`\`
import java.util.HashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        Map<String, Integer> marks = new HashMap<>();
        marks.put("Java", 70);
        try {
            int mark = Integer.parseInt("seventy");
            marks.put("C", mark);
        } catch (NumberFormatException e) {
            System.out.println("That is not a number");
        }
        System.out.println(marks.get("Java"));
    }
}
\`\`\`

## Remember
- Checked exceptions, like \`IOException\`, must be caught or declared with \`throws\`.
- Unchecked ones, like \`NullPointerException\`, usually mean a bug in your code.
- Catch the specific exception, not just \`Exception\`.

## Explain it out loud
- What is an exception?
- When would you use a Map instead of a List?
- What is the difference between checked and unchecked exceptions?`
  ],
  'Documents and collections': [
    'NoSQL Data Architectures',
    'Documents and collections',
    `NoSQL means databases that don't store everything in fixed tables. MongoDB stores documents, which look like JSON. A collection is a group of documents, a bit like a table.

Two documents in one collection can have different fields, so it is easy to change as you go. The price is that your app has to keep the data tidy.

**Put it inside or link it?** Put data inside the document if you always read it together, like an order and its items. Link by id if it is big, shared or changes a lot.

## Remember
- SQL suits data with lots of relationships and strict rules.
- NoSQL suits data that changes shape, or has to spread over many servers.
- The main types are document, key-value, column and graph.

## Explain it out loud
- How is a document different from a table row?
- When would you pick NoSQL over SQL?
- When would you put data inside a document instead of linking to it?`
  ],
  'MongoDB queries': [
    'NoSQL Data Architectures',
    'MongoDB queries',
    `You describe what you want as an object, and MongoDB gives back the documents that match.

\`\`\`
db.sessions.insertOne({ title: "Legs", places: 10 })
db.sessions.find({ places: { $gte: 5 } })
db.sessions.updateOne({ title: "Legs" }, { $set: { places: 9 } })
db.sessions.deleteOne({ title: "Legs" })
\`\`\`

For totals and grouping, use an aggregation. It is a list of steps, and each step passes its result to the next.

\`\`\`
db.bookings.aggregate([
  { $match: { status: "paid" } },
  { $group: { _id: "$sessionId", total: { $sum: "$price" } } }
])
\`\`\`

## Remember
- \`$gt\`, \`$gte\`, \`$lt\` and \`$in\` are the everyday comparisons.
- Use \`$set\` in an update to change only that field.
- An index makes searches faster but writes a little slower.

## Explain it out loud
- What does $match do in an aggregation?
- Why would you add an index, and what does it cost?`
  ],
  'Scripting basics': [
    'Systems Scripting',
    'Basics',
    `A script is a list of commands saved in a file, so the computer can repeat a job the same way every time. Good ones are for backups, renaming files and checking logs.

This example is Bash, used on Linux. Your module might use PowerShell or Python instead. The ideas are the same.

\`\`\`
#!/bin/bash
folder="\${1:-.}"
for file in "$folder"/*.txt; do
    if [ -s "$file" ]; then
        echo "$file has $(wc -l < "$file") lines"
    fi
done
\`\`\`

## Remember
- \`$1\` is the first thing typed after the script's name.
- Put quotes around variables, or file names with spaces will break it.
- \`|\` sends one command's output into the next. \`>\` writes it to a file, replacing what was there.
- An exit code of 0 means it worked.

## Explain it out loud
- Why write a script instead of doing it by hand?
- What does a pipe do?
- What does an exit code of 0 mean?`
  ],
  'Use cases': [
    'OO Analysis and Design',
    'Use cases',
    `A use case is one thing someone wants to get done with the system, like "Borrow a book". The person or system doing it is the actor.

Write the normal steps first. Then add what can go wrong, like the book already being out.

## Remember
- Name it as an action: "Pay fine", not "Payment screen".
- **Include** means that step always happens. **Extend** means it only happens sometimes.
- It says what the system does, not how it is built.

## Explain it out loud
- What does a use case describe?
- What is the difference between include and extend?`
  ],
  'Class diagrams': [
    'OO Analysis and Design',
    'Class diagrams',
    `A class diagram shows the classes, what each one holds and does, and how they connect. Each box has the name, then the fields, then the methods.

\`\`\`mermaid
classDiagram
  Person <|-- Student
  Course "1" o-- "many" Student
  class Person {
    -name
    +getName()
  }
\`\`\`

## Remember
- \`+\` is public and \`-\` is private.
- An empty triangle means inheritance, and points at the parent.
- A filled diamond means the part can't live without the whole. An empty diamond means it can.
- Numbers on the lines say how many, like 1 to many.

## Explain it out loud
- What does a class diagram show?
- What is the difference between a filled and an empty diamond?`
  ],
  'Sequence diagrams': [
    'OO Analysis and Design',
    'Sequence diagrams',
    `A sequence diagram shows objects talking to each other in order, for one use case. Time runs down the page.

\`\`\`mermaid
sequenceDiagram
  Member->>Website: book(session)
  Website->>Database: check places
  Database-->>Website: 3 left
  Website-->>Member: booked
\`\`\`

## Remember
- A solid arrow is a call. A dashed arrow is the reply.
- Each message should match a method on the class that receives it.

## Explain it out loud
- What does a sequence diagram show that a class diagram does not?`
  ]
};
