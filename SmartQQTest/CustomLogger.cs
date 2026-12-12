using net.mamoe.mirai.utils;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace SmartQQTest
{
    public class CustomLogger : MiraiLoggerPlatformBase
    {
        public override string getIdentity()
        {

            return "";
           // throw new NotImplementedException();
        }

        protected override void debug0(string str)
        {
           // throw new NotImplementedException();
        }

        protected override void debug0(string str, Exception t)
        {
            Console.WriteLine(t.ToString());

           // throw new NotImplementedException();
        }

        protected override void error0(string str)
        {
            //throw new NotImplementedException();
        }

        protected override void error0(string str, Exception t)
        {
            Console.WriteLine(t.ToString());
            // throw new NotImplementedException();
        }

        protected override void info0(string str)
        {
            //throw new NotImplementedException();
        }

        protected override void info0(string str, Exception t)
        {
            Console.WriteLine(t.ToString());
            // throw new NotImplementedException();
        }

        protected override void verbose0(string str)
        {
            //throw new NotImplementedException();
        }

        protected override void verbose0(string str, Exception t)
        {
            Console.WriteLine(t.ToString());
            //throw new NotImplementedException();
        }

        protected override void warning0(string str)
        {
           // throw new NotImplementedException();
        }

        protected override void warning0(string str, Exception t)
        {
            Console.WriteLine(t.ToString());
            //            throw new NotImplementedException();
        }
    }
}
